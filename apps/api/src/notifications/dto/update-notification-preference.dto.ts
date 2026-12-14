import { IsBoolean, IsIn, IsString } from 'class-validator';

const CHANNELS = ['in_app', 'email'] as const;
const TYPES = ['announcement', 'grade', 'certificate', 'report'] as const;

export class UpdateNotificationPreferenceDto {
  @IsIn(CHANNELS)
  channel!: (typeof CHANNELS)[number];

  @IsIn(TYPES)
  type!: (typeof TYPES)[number];

  @IsBoolean()
  enabled!: boolean;
}
