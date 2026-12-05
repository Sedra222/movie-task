import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Env } from './env.schema.js';
import { buildDataSourceOptions } from './typeorm.config.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        ...buildDataSourceOptions(config.get('DB_PATH', { infer: true })),
        // Entities registered with TypeOrmModule.forFeature() in each module.
        autoLoadEntities: true,
      }),
    }),
  ],
})
export class DatabaseModule {}
