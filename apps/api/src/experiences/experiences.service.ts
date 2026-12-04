import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma/prisma.service.js";

@Injectable()
export class ExperiencesService {
  constructor(private readonly prisma: PrismaService) {}

  async findPublished(organizationSlug: string, slug: string) {
    const experience = await this.prisma.experience.findFirst({
      where: {
        slug,
        status: "PUBLISHED",
        organization: { slug: organizationSlug },
        property: { status: "ACTIVE", organization: { slug: organizationSlug } },
      },
      select: {
        title: true,
        slug: true,
        property: { select: { title: true, city: true, state: true, latitude: true, longitude: true } },
        scenes: {
          orderBy: { position: "asc" },
          select: {
            id: true, type: true, title: true, description: true, position: true,
            latitude: true, longitude: true,
            places: { select: { id: true, name: true, category: true, latitude: true, longitude: true, distanceMeters: true, durationSeconds: true } },
          },
        },
      },
    });
    if (!experience) throw new NotFoundException("Experience not found");
    return experience;
  }
}
