import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const salas = ['sala_ambar', 'sala_atlantic', 'sala_gambinos', 'sala_blackjack', 'sala_blackjack2', 'sala_dora2'];
  
  console.log('Inyectando datos falsos de prueba...');
  
  for (const sala of salas) {
    // Generar un número aleatorio de ingresos (entre 5 y 30) para cada sala
    const ingresosCount = Math.floor(Math.random() * 26) + 5;
    
    const promesas = [];
    for (let i = 0; i < ingresosCount; i++) {
      promesas.push(
        prisma.ingreso.create({
          data: {
            // DNI falso aleatorio de 8 dígitos
            dni: `${Math.floor(Math.random() * 90000000) + 10000000}`,
            salaId: sala
          }
        })
      );
    }
    
    await Promise.all(promesas);
    console.log(`- ${ingresosCount} ingresos inyectados en ${sala}`);
  }
  
  console.log('¡Datos inyectados con éxito!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
