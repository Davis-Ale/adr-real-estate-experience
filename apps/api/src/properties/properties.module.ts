import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { PropertiesService } from "./properties.service.js";

@Module({
  imports: [DatabaseModule],
  providers: [PropertiesService],
  exports: [PropertiesService],
})
export class PropertiesModule {}
