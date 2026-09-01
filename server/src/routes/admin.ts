import express from 'express';
import multer from 'multer';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth';
import { parseLudopatasPDF } from '../utils/pdfParser';
import { parseLudopatasExcel } from '../utils/excelParser';
import fs from 'fs';
import path from 'path';

const router = express.Router();
const prisma = new PrismaClient();

// Configure Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `upload-${Date.now()}${ext}`);
  }
});

const upload = multer({ storage });

// Get all records (with pagination/search)
router.get('/ludopatas', authenticateToken, async (req, res) => {
  const { search } = req.query;
  
  try {
    const where: any = {};
    if (search) {
      where.OR = [
        { documento: { contains: String(search) } },
        { personaInscrita: { contains: String(search) } },
        { numRegistro: { contains: String(search) } }
      ];
    }

    const ludopatas = await prisma.ludopata.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 10000 // Limit for performance
    });

    const systemLog = await prisma.systemLog.findFirst({
      orderBy: { lastPdfUpload: 'desc' }
    });

    res.json({ data: ludopatas, lastUpload: systemLog?.lastPdfUpload });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener registros' });
  }
});

// Upload PDF/Excel and process
router.post('/upload', authenticateToken, upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se subió ningún archivo' });
  }

  try {
    const filePath = req.file.path;
    const buffer = fs.readFileSync(filePath);
    const ext = path.extname(req.file.originalname).toLowerCase();
    
    let records: any[] = [];

    if (ext === '.xlsx' || ext === '.xls') {
        records = await parseLudopatasExcel(buffer);
    } else {
        // Default to PDF
        records = await parseLudopatasPDF(buffer);
    }

    if (records.length === 0) {
      return res.status(400).json({ error: 'No se encontraron registros en el archivo.' });
    }

    // Deduplicate records by 'documento' to avoid unique constraint errors (PREPARE DATA BEFORE TRANSACTION)
    const uniqueRecordsMap = new Map();
    for (const record of records) {
        if (record.documento && !uniqueRecordsMap.has(record.documento)) {
            uniqueRecordsMap.set(record.documento, record);
        }
    }
    const uniqueRecords = Array.from(uniqueRecordsMap.values());
    console.log(`Original records: ${records.length}, Unique records: ${uniqueRecords.length}`);

    // Transaction: Delete all old, insert new, log upload
    await prisma.$transaction(async (tx) => {
      // 1. Delete old records
      await tx.ludopata.deleteMany({});

      // 2. Insert new records using createMany for performance
      if (uniqueRecords.length > 0) {
        // Process in chunks of 1000 to avoid any potential limits (though createMany handles this well)
        const BATCH_SIZE = 1000;
        for (let i = 0; i < uniqueRecords.length; i += BATCH_SIZE) {
          const batch = uniqueRecords.slice(i, i + BATCH_SIZE);
          await tx.ludopata.createMany({
            data: batch,
            skipDuplicates: true
          });
        }
      }

      // 3. Log system state
      await tx.systemLog.create({
        data: {
          pdfPath: req.file!.path,
          recordCount: uniqueRecords.length,
          lastPdfUpload: new Date()
        }
      });
    }, {
      maxWait: 10000, // 10s
      timeout: 60000  // 60s
    });

    res.json({ 
      message: 'Base de datos actualizada exitosamente', 
      count: uniqueRecords.length,
      timestamp: new Date()
    });

  } catch (error: any) {
    console.error('Error procesando PDF:', error);
    res.status(500).json({ 
      error: error.message || 'Error al procesar el archivo PDF. Verifique el formato.',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Dashboard stats
router.get('/stats', authenticateToken, async (req, res) => {
  try {
    const count = await prisma.ludopata.count();
    const lastLog = await prisma.systemLog.findFirst({
      orderBy: { lastPdfUpload: 'desc' }
    });
    
    res.json({
      totalRecords: count,
      lastUpdate: lastLog?.lastPdfUpload || null
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
});

// Ingreso stats (Today)
router.get('/ingresos-hoy', authenticateToken, async (req, res) => {
  try {
    const now = new Date();
    // Obtener la hora actual simulada en Perú (UTC-5)
    const peruTime = new Date(now.getTime() - (5 * 60 * 60 * 1000));
    // 00:00:00 de hoy en Perú equivale a las 05:00:00 UTC
    const startOfDay = new Date(Date.UTC(peruTime.getUTCFullYear(), peruTime.getUTCMonth(), peruTime.getUTCDate(), 5, 0, 0, 0));

    const ingresosGrouped = await prisma.ingreso.groupBy({
      by: ['salaId'],
      where: {
        fechaHora: {
          gte: startOfDay,
        },
      },
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: 'desc'
        }
      }
    });
    
    res.json({ data: ingresosGrouped });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener ingresos' });
  }
});

// Ingreso Gráfico (Intervalos)
router.get('/ingresos-grafico', authenticateToken, async (req, res) => {
  const { salaId, startDate, endDate } = req.query;
  
  if (!salaId || !startDate || !endDate) {
    return res.status(400).json({ error: 'salaId, startDate y endDate son requeridos' });
  }

  try {
    const [startYear, startMonth, startDay] = String(startDate).split('-');
    // Hora Perú (UTC-5): 00:00:00 Perú = 05:00:00 UTC
    const start = new Date(Date.UTC(Number(startYear), Number(startMonth) - 1, Number(startDay), 5, 0, 0, 0));
    
    const [endYear, endMonth, endDay] = String(endDate).split('-');
    // 23:59:59.999 Perú = 04:59:59.999 del día siguiente en UTC
    const end = new Date(Date.UTC(Number(endYear), Number(endMonth) - 1, Number(endDay), 28, 59, 59, 999));

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Fechas inválidas' });
    }

    const isSameDay = startYear === endYear && startMonth === endMonth && startDay === endDay;

    const ingresos = await prisma.ingreso.findMany({
      where: {
        salaId: String(salaId),
        fechaHora: {
          gte: start,
          lte: end,
        },
      },
      select: {
        fechaHora: true
      },
      orderBy: {
        fechaHora: 'asc'
      }
    });

    let chartData: any[] = [];
    
    // Función auxiliar para convertir a Hora Perú (UTC-5)
    const getPeruTime = (date: Date) => new Date(date.getTime() - (5 * 60 * 60 * 1000));

    if (isSameDay) {
      // Group by hour
      chartData = Array.from({ length: 24 }, (_, i) => ({
        label: `${String(i).padStart(2, '0')}:00`,
        count: 0
      }));

      ingresos.forEach(ingreso => {
        const peruTime = getPeruTime(ingreso.fechaHora);
        const hour = peruTime.getUTCHours();
        chartData[hour].count += 1;
      });
    } else {
      // Group by date
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const formatLabel = (peruDate: Date) => {
        if (diffDays <= 7) {
          const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
          return dias[peruDate.getUTCDay()];
        } else {
          return `${String(peruDate.getUTCDate()).padStart(2, '0')}/${String(peruDate.getUTCMonth() + 1).padStart(2, '0')}`;
        }
      };

      const dataMap = new Map(); // Key: exact YYYY-MM-DD, Value: count
      const labelsMap = new Map(); // Key: exact YYYY-MM-DD, Value: Label

      const current = new Date(start);
      while (current <= end) {
        const peruCurrent = getPeruTime(current);
        const exactKey = peruCurrent.toISOString().split('T')[0];
        dataMap.set(exactKey, 0);
        labelsMap.set(exactKey, formatLabel(peruCurrent));
        // Avanzar un día
        current.setDate(current.getDate() + 1);
      }

      ingresos.forEach(ingreso => {
        const peruTime = getPeruTime(ingreso.fechaHora);
        const exactKey = peruTime.toISOString().split('T')[0];
        if (dataMap.has(exactKey)) {
          dataMap.set(exactKey, dataMap.get(exactKey) + 1);
        }
      });

      chartData = Array.from(dataMap.entries()).map(([exactKey, count]) => ({
        label: labelsMap.get(exactKey),
        count
      }));
    }

    res.json({ data: chartData });
  } catch (error) {
    console.error('Error fetching ingresos-grafico:', error);
    res.status(500).json({ error: 'Error al obtener datos del gráfico' });
  }
});

// Historial de Ingresos Detallado
router.get('/historial-ingresos', authenticateToken, async (req, res) => {
  const { startDate, endDate, salaId } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ error: 'startDate y endDate son requeridos' });
  }

  try {
    const [startYear, startMonth, startDay] = String(startDate).split('-');
    // Hora Perú (UTC-5): 00:00:00 Perú = 05:00:00 UTC
    const start = new Date(Date.UTC(Number(startYear), Number(startMonth) - 1, Number(startDay), 5, 0, 0, 0));
    
    const [endYear, endMonth, endDay] = String(endDate).split('-');
    // 23:59:59.999 Perú = 04:59:59.999 del día siguiente en UTC
    const end = new Date(Date.UTC(Number(endYear), Number(endMonth) - 1, Number(endDay), 28, 59, 59, 999));

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Fechas inválidas' });
    }

    const whereClause: any = {
      fechaHora: {
        gte: start,
        lte: end,
      },
    };

    if (salaId && salaId !== 'todas') {
      whereClause.salaId = String(salaId);
    }

    // Obtenemos los ingresos
    const ingresos = await prisma.ingreso.findMany({
      where: whereClause,
      orderBy: {
        fechaHora: 'desc'
      }
    });

    // Calculamos frecuencias de DNI en este rango
    const frecuenciasDni: Record<string, number> = {};
    ingresos.forEach(ingreso => {
      frecuenciasDni[ingreso.dni] = (frecuenciasDni[ingreso.dni] || 0) + 1;
    });

    // Verificamos dinámicamente si el DNI está en la DB ludopata para mayor certeza
    const uniqueDnis = Array.from(new Set(ingresos.map(i => i.dni)));
    const ludopatasInDb = await prisma.ludopata.findMany({
      where: {
        documento: { in: uniqueDnis }
      },
      select: { documento: true }
    });
    const ludopatasSet = new Set(ludopatasInDb.map(l => l.documento));

    const responseData = ingresos.map(ingreso => ({
      id: ingreso.id,
      dni: ingreso.dni,
      salaId: ingreso.salaId,
      fechaHora: ingreso.fechaHora,
      vecesIngresado: frecuenciasDni[ingreso.dni],
      isLudopata: ludopatasSet.has(ingreso.dni) || ingreso.status === 'RECHAZADO',
      status: ingreso.status
    }));

    res.json({ data: responseData });
  } catch (error) {
    console.error('Error fetching historial-ingresos:', error);
    res.status(500).json({ error: 'Error al obtener historial de ingresos' });
  }
});

export default router;
