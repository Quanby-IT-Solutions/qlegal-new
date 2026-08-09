import { Module } from "@nestjs/common"

import { HomeController } from "./home.controller"
import { HomeDemoVideoHttpController } from "./home-demo-video.http.controller"
import { HomeService } from "./home.service"

@Module({
	controllers: [HomeController, HomeDemoVideoHttpController],
	providers: [HomeService],
})
export class HomeModule {}
