import express from 'express';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

// Verify DNI
router.post('/verify', async (req, res) => {
  const { dni, sala } = req.body;

  if (!dni) {
    return res.status(400).json({ error: 'El DNI es obligatorio' });
  }

  try {
    const ludopata = await prisma.ludopata.findFirst({
      where: {
        documento: dni,
      },
    });

    if (ludopata) {
      // DNI en la lista de exclusión -> Registramos intento rechazado
      if (sala) {
        await prisma.ingreso.create({
          data: {
            dni,
            salaId: sala,
            status: "RECHAZADO"
          }
        });
      }
      return res.json({ found: true, data: ludopata });
    } else {
      // DNI APTO -> Registramos el ingreso si viene la sala
      if (sala) {
        await prisma.ingreso.create({
          data: {
            dni,
            salaId: sala,
            status: "APTO"
          }
        });
      }
      return res.json({ found: false });
    }
  } catch (error: any) {
    console.error('Security Check Error:', error);
    res.status(500).json({ 
      error: 'Error al verificar DNI',
      details: error.message 
    });
  }
});

export default router;
