import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Eliminando todos los registros de prueba (Ingresos)...');
  
  const result = await prisma.ingreso.deleteMany({});
  
  console.log(`¡Se eliminaron ${result.count} ingresos de prueba exitosamente!`);
}

main()
  .catch((e) => {
    console.error('Error al limpiar datos:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
