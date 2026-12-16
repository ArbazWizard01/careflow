import { ApiProperty } from '@nestjs/swagger';
import {
  EmailField,
  PasswordField,
  TrimmedText,
} from '../../common/validation/fields';

export class LoginDto {
  @EmailField()
  email!: string;

  @PasswordField(1)
  password!: string;
}

export class RegisterDto {
  @ApiProperty({ maxLength: 120 })
  @TrimmedText(120, 2)
  name!: string;

  @EmailField()
  email!: string;

  @PasswordField()
  password!: string;
}
