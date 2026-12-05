import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';

describe('DatabaseModule', () => {
  it('connects to an in-memory SQLite database with migrations, not synchronize', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const dataSource = moduleRef.get(DataSource);

    expect(dataSource.isInitialized).toBe(true);
    expect(dataSource.options).toMatchObject({
      type: 'better-sqlite3',
      database: ':memory:',
      synchronize: false,
      migrationsRun: true,
    });

    await moduleRef.close();
  });
});
