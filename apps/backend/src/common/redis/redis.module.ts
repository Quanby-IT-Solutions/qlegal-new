import { Global, Module } from "@nestjs/common"

import { RedisService } from "./redis.service"

export const REDIS_CLIENT = Symbol("REDIS_CLIENT")

export type RedisClient = ReturnType<RedisService["getClient"]>

@Global()
@Module({
	providers: [
		RedisService,
		{
			provide: REDIS_CLIENT,
			inject: [RedisService],
			useFactory: (redis: RedisService): RedisClient => redis.getClient(),
		},
	],
	exports: [RedisService, REDIS_CLIENT],
})
export class RedisModule {}
