import { Module } from "@nestjs/common"

import { HomeDemoVideoHttpController } from "./home-demo-video.http.controller"
import { HomeController } from "./home.controller"
import { HomeService } from "./home.service"

@Module({
	controllers: [HomeController, HomeDemoVideoHttpController],
	providers: [HomeService],
})
export class HomeModule {}
