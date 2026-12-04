import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma/prisma.service.js';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.organization.findUnique({
      where: { id },
      select: { id: true, name: true, slug: true, createdAt: true },
    });
  }
}
