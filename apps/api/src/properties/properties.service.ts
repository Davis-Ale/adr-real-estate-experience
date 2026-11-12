import type { Property } from "@adr/database";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma/prisma.service.js";

@Injectable()
export class PropertiesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string): Promise<Property[]> {
    return this.prisma.property.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(
    organizationId: string,
    id: string,
  ): Promise<Property | null> {
    return this.prisma.property.findFirst({
      where: {
        id,
        organizationId,
      },
    });
  }
}
