import { Controller, Get, Param, BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { ExperiencesService } from "./experiences.service.js";

const slugSchema = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

@Controller("experiences")
export class ExperiencesController {
  constructor(private readonly experiences: ExperiencesService) {}

  @Get(":organization/:slug")
  findPublished(@Param("organization") organization: string, @Param("slug") slug: string) {
    const org = slugSchema.safeParse(organization);
    const exp = slugSchema.safeParse(slug);
    if (!org.success || !exp.success) throw new BadRequestException("Invalid experience identifier");
    return this.experiences.findPublished(org.data, exp.data);
  }
}
