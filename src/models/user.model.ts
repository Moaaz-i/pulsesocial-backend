import bcrypt from 'bcryptjs';
import mongoose, { type Document, type Model, Schema } from 'mongoose';
import { env } from '../config';
import {
  AuthProvider,
  ProfileVisibility,
  USER_CONSTANTS,
  UserRole,
} from '../constants';

export interface NotificationPreferences {
  pushEnabled: boolean;
  soundEnabled: boolean;
  follow: boolean;
  followRequest: boolean;
  reaction: boolean;
  comment: boolean;
  message: boolean;
  groupInvite: boolean;
}

export interface IUser {
  fullName: string;
  username: string;
  email: string;
  password?: string;
  provider: AuthProvider;
  googleId?: string;
  isEmailVerified: boolean;
  role: UserRole;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  location?: string;
  visibility: ProfileVisibility;
  followersCount: number;
  followingCount: number;
  pronouns?: string;
  interests: string[];
  language: 'en' | 'ar';
  timezone?: string;
  isVerified: boolean;
  accountType: 'personal' | 'creator' | 'business';
  pinnedPost?: mongoose.Types.ObjectId;
  notificationPreferences: NotificationPreferences;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
}

export type UserDocument = Document & IUser & IUserMethods;

type UserModelType = Model<IUser, object, IUserMethods>;

const userSchema = new Schema<IUser, UserModelType, IUserMethods>(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: USER_CONSTANTS.USERNAME_MIN_LENGTH,
      maxlength: USER_CONSTANTS.USERNAME_MAX_LENGTH,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      select: false,
      minlength: 8,
    },
    provider: {
      type: String,
      enum: Object.values(AuthProvider),
      default: AuthProvider.LOCAL,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    role: {
      type: String,
      enum: Object.values(UserRole),
      default: UserRole.USER,
    },
    avatar: {
      type: String,
      default: '',
    },
    coverImage: {
      type: String,
      default: '',
    },
    bio: {
      type: String,
      maxlength: USER_CONSTANTS.BIO_MAX_LENGTH,
      default: '',
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    visibility: {
      type: String,
      enum: Object.values(ProfileVisibility),
      default: ProfileVisibility.PUBLIC,
    },
    followersCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    followingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    pronouns: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    interests: {
      type: [String],
      default: [],
    },
    language: {
      type: String,
      enum: ['en', 'ar'],
      default: 'en',
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    accountType: {
      type: String,
      enum: ['personal', 'creator', 'business'],
      default: 'personal',
    },
    pinnedPost: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
    },
    notificationPreferences: {
      pushEnabled: { type: Boolean, default: true },
      soundEnabled: { type: Boolean, default: true },
      follow: { type: Boolean, default: true },
      followRequest: { type: Boolean, default: true },
      reaction: { type: Boolean, default: true },
      comment: { type: Boolean, default: true },
      message: { type: Boolean, default: true },
      groupInvite: { type: Boolean, default: true },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ fullName: 'text', username: 'text' });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) {
    return next();
  }

  this.password = await bcrypt.hash(this.password, env.BCRYPT_SALT_ROUNDS);
  next();
});

userSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  if (!this.password) {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model<IUser, UserModelType>('User', userSchema);
