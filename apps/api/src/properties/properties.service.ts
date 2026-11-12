import { Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma/prisma.service.js";

@Injectable()
export class PropertiesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(organizationId: string) {
    return this.prisma.property.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
    });
  }

  findById(organizationId: string, id: string) {
    return this.prisma.property.findFirst({
      where: {
        id,
        organizationId,
      },
    });
  }
}
