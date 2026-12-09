import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from '../src/database/prisma/prisma.service.js';
import { isolatedDatabaseUrl } from './isolated-database.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.DATABASE_URL = isolatedDatabaseUrl();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health (GET)', () => {
    return request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok' });
  });

  it('connects only to the isolated PostgreSQL database', async () => {
    const rows = await app.get(PrismaService).$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    expect(rows[0]?.name).toMatch(/^adr_test(?:_[a-z0-9_]+)?$/);
  });

  afterEach(async () => {
    await app?.close();
  });
});
