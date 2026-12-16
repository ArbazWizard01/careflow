import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { validateEnvironment } from './config/environment';
import { HealthController } from './health-controller';
import { AppointmentModule } from './modules/appointments/appointment-module';
import { AssistModule } from './modules/care-assist/assist-module';
import { ClinicalModule } from './modules/clinical/clinical-module';
import { AuthModule } from './modules/auth/auth-module';
import { AvailabilityModule } from './modules/availability/availability-module';
import { DoctorModule } from './modules/doctors/doctor-module';
import { SpecializationModule } from './modules/specializations/specialization-module';
import { UserModule } from './modules/users/user-module';
import { PrismaModule } from './prisma/prisma-module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
    }),
    PrismaModule,
    AuthModule,
    UserModule,
    SpecializationModule,
    DoctorModule,
    AvailabilityModule,
    AppointmentModule,
    ClinicalModule,
    AssistModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
