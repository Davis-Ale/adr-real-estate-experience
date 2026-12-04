import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { ExperiencesController } from "./experiences.controller.js";
import { ExperiencesService } from "./experiences.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [ExperiencesController],
  providers: [ExperiencesService],
})
export class ExperiencesModule {}
