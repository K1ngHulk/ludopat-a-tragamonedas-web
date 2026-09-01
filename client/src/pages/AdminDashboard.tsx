import { useState, useEffect, useRef } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { FaUpload, FaSignOutAlt, FaSearch, FaDownload, FaDatabase, FaShieldAlt, FaDice, FaDesktop, FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface LudopataRecord {
  id: number;
  numRegistro: string;
  personaInscrita: string;
  documento: string;
  contacto: string;
  ubigeo: string;
  fechaPublicacion: string;
}

interface HistorialIngreso {
  id: number;
  dni: string;
  salaId: string;
  fechaHora: string;
  vecesIngresado: number;
  isLudopata: boolean;
  status: string;
}

const AdminDashboard = () => {
  const [records, setRecords] = useState<LudopataRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lastUpload, setLastUpload] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [ingresos, setIngresos] = useState<{ salaId: string; _count: { id: number } }[]>([]);
  
  // Chart State
  const [selectedSala, setSelectedSala] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [activePreset, setActivePreset] = useState<string | null>('hoy');
  const [chartData, setChartData] = useState<any[]>([]);
  const [loadingChart, setLoadingChart] = useState(false);
  
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Historial State
  const [historialRecords, setHistorialRecords] = useState<HistorialIngreso[]>([]);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialStartDate, setHistorialStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [historialEndDate, setHistorialEndDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [historialSala, setHistorialSala] = useState<string>('todas');
  const [historialPage, setHistorialPage] = useState(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/ludopatas', {
        params: { search }
      });
      setRecords(response.data.data);
      setLastUpload(response.data.lastUpload);
      setCurrentPage(1); // Reset to first page on new data

      // Fetch today's ingresos
      try {
        const resIngresos = await api.get('/admin/ingresos-hoy');
        setIngresos(resIngresos.data.data);
      } catch (err) {
        console.error('Error fetching ingresos:', err);
      }
    } catch (error) {
      console.error('Error fetching records:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [search]);

  // Fetch Chart Data
  useEffect(() => {
    if (selectedSala && startDate && endDate) {
      const fetchChart = async () => {
        setLoadingChart(true);
        try {
          const response = await api.get('/admin/ingresos-grafico', {
            params: { salaId: selectedSala, startDate, endDate }
          });
          setChartData(response.data.data);
        } catch (error) {
          console.error('Error fetching chart data:', error);
        } finally {
          setLoadingChart(false);
        }
      };
      fetchChart();
    }
  }, [selectedSala, startDate, endDate]);

  const fetchHistorial = async () => {
    setHistorialLoading(true);
    try {
      const response = await api.get('/admin/historial-ingresos', {
        params: { 
          startDate: historialStartDate, 
          endDate: historialEndDate, 
          salaId: historialSala 
        }
      });
      setHistorialRecords(response.data.data);
      setHistorialPage(1);
    } catch (error) {
      console.error('Error fetching historial:', error);
    } finally {
      setHistorialLoading(false);
    }
  };

  useEffect(() => {
    fetchHistorial();
  }, [historialStartDate, historialEndDate, historialSala]);

  const setDatePreset = (preset: 'hoy' | 'ayer' | 'semana' | 'mes') => {
    setActivePreset(preset);
    const today = new Date();
    const formatDate = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    if (preset === 'hoy') {
      setStartDate(formatDate(today));
      setEndDate(formatDate(today));
    } else if (preset === 'ayer') {
      const ayer = new Date(today);
      ayer.setDate(ayer.getDate() - 1);
      setStartDate(formatDate(ayer));
      setEndDate(formatDate(ayer));
    } else if (preset === 'semana') {
      const inicioSemana = new Date(today);
      const day = inicioSemana.getDay() || 7;
      inicioSemana.setDate(inicioSemana.getDate() - day + 1);
      setStartDate(formatDate(inicioSemana));
      setEndDate(formatDate(today));
    } else if (preset === 'mes') {
      const inicioMes = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(formatDate(inicioMes));
      setEndDate(formatDate(today));
    }
  };

  // Pagination Logic
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = records.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(records.length / itemsPerPage);

  const handlePageChange = (pageNumber: number) => {
    setCurrentPage(pageNumber);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getPageNumbers = () => {
    const delta = 2; // Number of pages to show on each side of current page
    const range = [];
    const rangeWithDots = [];
    let l;

    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
        range.push(i);
      }
    }

    for (let i of range) {
      if (l) {
        if (i - l === 2) {
          rangeWithDots.push(l + 1);
        } else if (i - l !== 1) {
          rangeWithDots.push('...');
        }
      }
      rangeWithDots.push(i);
      l = i;
    }

    return rangeWithDots;
  };

  // Pagination Logic for Historial
  const historialItemsPerPage = 15;
  const hIndexOfLastItem = historialPage * historialItemsPerPage;
  const hIndexOfFirstItem = hIndexOfLastItem - historialItemsPerPage;
  const hCurrentItems = historialRecords.slice(hIndexOfFirstItem, hIndexOfLastItem);
  const hTotalPages = Math.ceil(historialRecords.length / historialItemsPerPage);

  const hGetPageNumbers = () => {
    const delta = 2;
    const range = [];
    const rangeWithDots = [];
    let l;

    for (let i = 1; i <= hTotalPages; i++) {
      if (i === 1 || i === hTotalPages || (i >= historialPage - delta && i <= historialPage + delta)) {
        range.push(i);
      }
    }

    for (let i of range) {
      if (l) {
        if (i - l === 2) {
          rangeWithDots.push(l + 1);
        } else if (i - l !== 1) {
          rangeWithDots.push('...');
        }
      }
      rangeWithDots.push(i);
      l = i;
    }

    return rangeWithDots;
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('pdf', file);

    setUploading(true);
    try {
      await api.post('/admin/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert('Base de datos actualizada correctamente');
      fetchRecords();
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Error al subir el archivo';
      alert(`Error: ${errorMessage}`);
      console.error('Upload failed:', error);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const exportToExcel = () => {
    const ws = XLSX.utils.json_to_sheet(records);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ludopatas");
    XLSX.writeFile(wb, "Base_Ludopatas_SafePlay.xlsx");
  };

  return (
    <div className="min-h-screen bg-security-950 bg-grid-pattern font-sans text-white selection:bg-security-primary/30">
      {/* Navbar */}
      <nav className="bg-security-900/80 backdrop-blur-md border-b border-security-800 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="bg-security-800/50 p-2 rounded-lg border border-security-700">
                <FaShieldAlt className="text-2xl text-security-primary" />
              </div>
              <div>
                <h1 className="text-xl font-black text-white tracking-wider leading-none">
                  SAFE<span className="text-security-primary">PLAY</span>
                </h1>
                <p className="text-[0.6rem] text-security-400 font-bold tracking-[0.2em] uppercase">
                  Admin Console
                </p>
              </div>
            </div>

            {/* Right Side */}
            <div className="flex items-center gap-6">
              <div className="hidden md:block text-right">
                <p className="text-xs text-security-500 uppercase tracking-wider font-bold">Última Actualización</p>
                <div className="flex items-center justify-end gap-2">
                  <div className={`w-2 h-2 rounded-full ${lastUpload ? 'bg-security-success animate-pulse' : 'bg-security-danger'}`} />
                  <p className="font-mono text-sm text-security-300">
                    {lastUpload ? new Date(lastUpload).toLocaleString() : 'Pendiente'}
                  </p>
                </div>
              </div>
              
              <div className="h-8 w-px bg-security-800 hidden md:block" />

              <button 
                onClick={() => navigate('/security')}
                className="flex items-center gap-2 text-security-400 hover:text-white transition-colors text-sm font-medium px-3 py-2 rounded-lg hover:bg-security-800"
              >
                <FaDesktop /> 
                <span className="hidden sm:inline">Ir al Escáner</span>
              </button>

              <button 
                onClick={handleLogout}
                className="flex items-center gap-2 text-security-400 hover:text-security-danger transition-colors text-sm font-medium px-3 py-2 rounded-lg hover:bg-security-danger/10"
              >
                <FaSignOutAlt /> 
                <span className="hidden sm:inline">Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Stats / Header */}
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
              <FaDatabase className="text-security-primary" />
              Base de Datos
            </h2>
            <p className="text-security-400">Gestión de registros del sistema de exclusión.</p>
          </div>
          <div className="flex gap-2">
            <div className="bg-security-900/50 border border-security-800 px-4 py-2 rounded-lg">
              <span className="text-xs text-security-500 uppercase font-bold block">Total Registros (DNI)</span>
              <span className="text-xl font-mono font-bold text-white">{records.length}</span>
            </div>
          </div>
        </div>

        {/* Ingresos Hoy Widget */}
        <div className="mb-8">
          <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-3">
            <FaDesktop className="text-security-primary" /> Accesos APTOS Hoy (Por Sala)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {['sala_ambar', 'sala_atlantic', 'sala_gambinos', 'sala_blackjack', 'sala_blackjack2', 'sala_dora2'].map((salaId) => {
              const ingresoData = ingresos.find(i => i.salaId === salaId);
              const count = ingresoData ? ingresoData._count.id : 0;
              return (
                <button 
                  key={salaId} 
                  onClick={() => setSelectedSala(salaId)}
                  className={`bg-security-900/60 border ${selectedSala === salaId ? 'border-security-primary ring-2 ring-security-primary/20' : 'border-security-700/50 hover:bg-security-800/80'} p-3 rounded-xl flex flex-col items-center justify-center transition-all shadow-lg focus:outline-none`}
                >
                  <span className="text-[10px] text-security-400 font-bold uppercase tracking-widest text-center truncate w-full">
                    {salaId.replace('sala_', 'SALA ')}
                  </span>
                  <span className="text-3xl font-black text-security-success mt-1 drop-shadow-md">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Gráfico Detallado (Aparece al seleccionar una sala) */}
        {selectedSala && (
          <div className="mb-8 bg-security-900/60 border border-security-700/50 rounded-2xl p-6 shadow-2xl animate-fade-in relative overflow-hidden">
            <div className="absolute inset-0 bg-security-primary/5 pointer-events-none"></div>
            <div className="relative z-10">
              <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 gap-4 border-b border-security-800 pb-4">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <FaDesktop className="text-security-primary" /> 
                  Afluencia: {selectedSala.replace('sala_', 'SALA ').toUpperCase()}
                </h3>
                
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full xl:w-auto overflow-x-auto pb-2 sm:pb-0">
                  <div className="flex bg-security-950/50 border border-security-800 rounded-lg p-1 shrink-0">
                    <button onClick={() => setDatePreset('hoy')} className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${activePreset === 'hoy' ? 'bg-security-primary text-white' : 'text-security-400 hover:text-white hover:bg-security-800'}`}>Hoy</button>
                    <button onClick={() => setDatePreset('ayer')} className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${activePreset === 'ayer' ? 'bg-security-primary text-white' : 'text-security-400 hover:text-white hover:bg-security-800'}`}>Ayer</button>
                    <button onClick={() => setDatePreset('semana')} className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${activePreset === 'semana' ? 'bg-security-primary text-white' : 'text-security-400 hover:text-white hover:bg-security-800'}`}>Esta Semana</button>
                    <button onClick={() => setDatePreset('mes')} className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${activePreset === 'mes' ? 'bg-security-primary text-white' : 'text-security-400 hover:text-white hover:bg-security-800'}`}>Este Mes</button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input 
                      type="date" 
                      value={startDate}
                      onChange={(e) => { setStartDate(e.target.value); setActivePreset(null); }}
                      className="bg-security-950/50 border border-security-700 rounded-lg px-2 py-1 text-white focus:outline-none focus:border-security-primary text-xs font-mono"
                    />
                    <span className="text-security-500 text-xs">a</span>
                    <input 
                      type="date" 
                      value={endDate}
                      onChange={(e) => { setEndDate(e.target.value); setActivePreset(null); }}
                      className="bg-security-950/50 border border-security-700 rounded-lg px-2 py-1 text-white focus:outline-none focus:border-security-primary text-xs font-mono"
                    />
                  </div>

                  <button 
                    onClick={() => setSelectedSala(null)}
                    className="p-1 px-4 ml-auto text-security-400 hover:text-white hover:bg-security-danger/20 rounded-lg transition-colors text-sm font-bold shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div className="h-[300px] w-full">
                {loadingChart ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="w-10 h-10 border-4 border-security-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                      <XAxis 
                        dataKey="label" 
                        stroke="#6b7280" 
                        fontSize={12} 
                        tickLine={false} 
                        axisLine={false} 
                      />
                      <YAxis 
                        stroke="#6b7280" 
                        fontSize={12} 
                        tickLine={false} 
                        axisLine={false} 
                        allowDecimals={false}
                      />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', color: '#fff', borderRadius: '0.75rem', padding: '10px' }}
                        itemStyle={{ color: '#3b82f6', fontWeight: 'bold' }}
                        labelStyle={{ color: '#9ca3af', marginBottom: '5px' }}
                        cursor={{ stroke: '#374151', strokeWidth: 1, strokeDasharray: '5 5' }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="count" 
                        name="Ingresos"
                        stroke="#3b82f6" 
                        strokeWidth={3} 
                        dot={{ r: 4, fill: '#111827', strokeWidth: 2 }} 
                        activeDot={{ r: 6, fill: '#3b82f6', stroke: '#60a5fa', strokeWidth: 2 }} 
                        animationDuration={1500}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Actions Bar */}
        <div className="flex flex-col md:flex-row gap-4 mb-6 bg-security-900/40 p-4 rounded-xl border border-security-800 backdrop-blur-sm">
          {/* Search */}
          <div className="relative flex-1 w-full md:min-w-[300px]">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-security-500" />
            <input
              type="text"
              placeholder="Buscar por DNI o Nombre..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-security-950/50 border border-security-700 rounded-lg focus:ring-2 focus:ring-security-primary/50 focus:border-security-primary focus:outline-none text-white placeholder-security-600 transition-all"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <input
              type="file"
              accept=".pdf,.xlsx,.xls"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
            />
            
            <button 
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-security-primary hover:bg-blue-600 text-white px-6 py-3 rounded-lg transition-all shadow-lg shadow-security-primary/20 disabled:opacity-50 disabled:cursor-not-allowed font-medium border border-white/10"
            >
              {uploading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <FaUpload />
              )}
              {uploading ? 'Procesando...' : 'Importar PDF / Excel'}
            </button>

            <button 
              onClick={exportToExcel}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-security-900 hover:bg-security-800 text-security-success border border-security-success/30 px-6 py-3 rounded-lg transition-all shadow-lg hover:shadow-security-success/10 font-medium"
            >
              <FaDownload /> 
              <span className="inline">Excel</span>
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="bg-security-900/40 backdrop-blur-md rounded-xl border border-security-800 overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-security-950/50 border-b border-security-800">
                  <th className="px-6 py-5 text-xs font-bold text-security-400 uppercase tracking-wider">N° Registro</th>
                  <th className="px-6 py-5 text-xs font-bold text-security-400 uppercase tracking-wider">Persona Inscrita</th>
                  <th className="px-6 py-5 text-xs font-bold text-security-400 uppercase tracking-wider">Documento</th>
                  <th className="px-6 py-5 text-xs font-bold text-security-400 uppercase tracking-wider">Fecha Pub.</th>
                  <th className="px-6 py-5 text-xs font-bold text-security-400 uppercase tracking-wider">Ubigeo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-security-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-20 text-center">
                      <div className="flex flex-col items-center justify-center gap-4">
                        <div className="w-10 h-10 border-4 border-security-primary/30 border-t-security-primary rounded-full animate-spin" />
                        <p className="text-security-400 animate-pulse">Cargando registros...</p>
                      </div>
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-20 text-center text-security-500">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <FaSearch className="text-4xl text-security-800" />
                        <p>No se encontraron registros en la base de datos</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  currentItems.map((record) => (
                    <tr key={record.id} className="group hover:bg-security-800/30 transition-colors">
                      <td className="px-6 py-4 font-mono text-sm text-security-300 group-hover:text-security-primary transition-colors">
                        {record.numRegistro || '-'}
                      </td>
                      <td className="px-6 py-4 font-medium text-white">
                        {record.personaInscrita}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-security-primary/10 text-security-primary border border-security-primary/20">
                          <FaDice className="text-[0.6rem]" />
                          {record.documento}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-security-400 font-mono">
                        {record.fechaPublicacion || '-'}
                      </td>
                      <td className="px-6 py-4 text-sm text-security-400">
                        {record.ubigeo || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination / Footer */}
          <div className="px-6 py-4 bg-security-950/30 border-t border-security-800 text-sm text-security-500 flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-2">
               <span>Mostrando {indexOfFirstItem + 1} - {Math.min(indexOfLastItem, records.length)} de {records.length} registros</span>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button 
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-security-900/50 border border-security-700 hover:bg-security-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-security-400 hover:text-white"
                >
                  <FaChevronLeft className="text-xs" />
                </button>
                
                {getPageNumbers().map((page, index) => (
                  <button
                    key={index}
                    onClick={() => typeof page === 'number' ? handlePageChange(page) : null}
                    disabled={typeof page !== 'number'}
                    className={`min-w-[32px] h-8 flex items-center justify-center rounded-lg text-xs font-medium border transition-all ${
                      page === currentPage 
                        ? 'bg-security-primary text-white border-security-primary shadow-lg shadow-security-primary/20' 
                        : typeof page === 'number'
                          ? 'bg-security-900/50 border-security-700 text-security-400 hover:text-white hover:bg-security-800 hover:border-security-600'
                          : 'bg-transparent border-transparent text-security-600 cursor-default'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button 
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg bg-security-900/50 border border-security-700 hover:bg-security-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-security-400 hover:text-white"
                >
                  <FaChevronRight className="text-xs" />
                </button>
              </div>
            )}

            <div className="hidden md:flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-security-success" />
              <span>Sistema Operativo</span>
            </div>
          </div>
        </div>

        {/* Historial de Escaneos (Detección de Duplicados) */}
        <div className="mt-12 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
              <FaShieldAlt className="text-security-primary" />
              Auditoría de Escaneos
            </h2>
            <p className="text-security-400">Verifique ingresos múltiples y bloqueos de ludópatas.</p>
          </div>
        </div>

        <div className="bg-security-900/40 backdrop-blur-md rounded-xl border border-security-800 p-6 shadow-2xl mb-12">
          {/* Filters */}
          <div className="flex flex-wrap gap-4 items-end mb-6 bg-security-950/50 p-4 rounded-lg border border-security-800">
            <div>
              <label className="block text-xs font-bold text-security-500 uppercase mb-1">Fecha Inicio</label>
              <input 
                type="date" 
                value={historialStartDate}
                onChange={(e) => setHistorialStartDate(e.target.value)}
                className="bg-security-900 border border-security-700 rounded-lg px-3 py-2 text-white focus:border-security-primary focus:outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-security-500 uppercase mb-1">Fecha Fin</label>
              <input 
                type="date" 
                value={historialEndDate}
                onChange={(e) => setHistorialEndDate(e.target.value)}
                className="bg-security-900 border border-security-700 rounded-lg px-3 py-2 text-white focus:border-security-primary focus:outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-security-500 uppercase mb-1">Sala</label>
              <select 
                value={historialSala}
                onChange={(e) => setHistorialSala(e.target.value)}
                className="bg-security-900 border border-security-700 rounded-lg px-3 py-2 text-white focus:border-security-primary focus:outline-none text-sm min-w-[150px]"
              >
                <option value="todas">Todas las Salas</option>
                <option value="sala_ambar">SALA AMBAR</option>
                <option value="sala_atlantic">SALA ATLANTIC</option>
                <option value="sala_gambinos">SALA GAMBINOS</option>
                <option value="sala_blackjack">SALA BLACKJACK</option>
                <option value="sala_blackjack2">SALA BLACKJACK 2</option>
                <option value="sala_dora2">SALA DORA 2</option>
              </select>
            </div>
            <button 
              onClick={fetchHistorial}
              disabled={historialLoading}
              className="bg-security-primary hover:bg-blue-600 text-white px-6 py-2 rounded-lg font-bold transition-colors disabled:opacity-50 h-[38px] flex items-center justify-center min-w-[100px]"
            >
              {historialLoading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : 'Filtrar'}
            </button>
          </div>

          {/* Table */}
          <div className="overflow-x-auto border border-security-800 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-security-950/80 border-b border-security-800">
                  <th className="px-6 py-4 text-xs font-bold text-security-400 uppercase">N° DNI</th>
                  <th className="px-6 py-4 text-xs font-bold text-security-400 uppercase text-center">Veces Ingresado<br/><span className="text-[10px] font-normal opacity-70">(En periodo)</span></th>
                  <th className="px-6 py-4 text-xs font-bold text-security-400 uppercase text-center">Ludópata</th>
                  <th className="px-6 py-4 text-xs font-bold text-security-400 uppercase">Sala</th>
                  <th className="px-6 py-4 text-xs font-bold text-security-400 uppercase">Fecha</th>
                  <th className="px-6 py-4 text-xs font-bold text-security-400 uppercase">Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-security-800/50">
                {historialLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-security-400">Cargando datos...</td>
                  </tr>
                ) : hCurrentItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-security-500">No hay ingresos registrados en este rango.</td>
                  </tr>
                ) : (
                  hCurrentItems.map((ingreso) => (
                    <tr key={ingreso.id} className="hover:bg-security-800/30 transition-colors">
                      <td className="px-6 py-3 font-mono font-medium text-white">{ingreso.dni}</td>
                      <td className="px-6 py-3 text-center">
                        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${ingreso.vecesIngresado > 1 ? 'bg-security-danger/20 text-security-danger border border-security-danger/30' : 'bg-security-800 text-security-300'}`}>
                          {ingreso.vecesIngresado}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-center">
                        {ingreso.isLudopata ? (
                          <span className="inline-flex px-2 py-1 rounded bg-security-danger/20 text-security-danger text-xs font-bold uppercase tracking-wider border border-security-danger/30">Sí (Bloqueado)</span>
                        ) : (
                          <span className="inline-flex px-2 py-1 rounded bg-security-success/10 text-security-success text-xs font-bold uppercase tracking-wider border border-security-success/20">No (Apto)</span>
                        )}
                      </td>
                      <td className="px-6 py-3 text-sm text-security-300">{ingreso.salaId.replace('sala_', 'SALA ').toUpperCase()}</td>
                      <td className="px-6 py-3 text-sm text-security-300 font-mono">
                        {new Date(ingreso.fechaHora).toLocaleDateString('es-PE')}
                      </td>
                      <td className="px-6 py-3 text-sm text-security-400 font-mono">
                        {new Date(ingreso.fechaHora).toLocaleTimeString('es-PE')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {hTotalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-6">
              <button 
                onClick={() => setHistorialPage(prev => Math.max(prev - 1, 1))}
                disabled={historialPage === 1}
                className="p-2 rounded-lg bg-security-900 border border-security-700 hover:bg-security-800 disabled:opacity-50 text-security-400"
              >
                <FaChevronLeft className="text-xs" />
              </button>
              
              {hGetPageNumbers().map((page, index) => (
                <button
                  key={index}
                  onClick={() => typeof page === 'number' ? setHistorialPage(page) : null}
                  disabled={typeof page !== 'number'}
                  className={`min-w-[32px] h-8 flex items-center justify-center rounded-lg text-xs font-medium border transition-all ${
                    page === historialPage 
                      ? 'bg-security-primary text-white border-security-primary shadow-lg shadow-security-primary/20' 
                      : typeof page === 'number'
                        ? 'bg-security-900 border-security-700 text-security-400 hover:text-white hover:bg-security-800'
                        : 'bg-transparent border-transparent text-security-600 cursor-default'
                  }`}
                >
                  {page}
                </button>
              ))}

              <button 
                onClick={() => setHistorialPage(prev => Math.min(prev + 1, hTotalPages))}
                disabled={historialPage === hTotalPages}
                className="p-2 rounded-lg bg-security-900 border border-security-700 hover:bg-security-800 disabled:opacity-50 text-security-400"
              >
                <FaChevronRight className="text-xs" />
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;