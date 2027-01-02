import { Schema, model, type Model } from 'mongoose';

export interface IMovie {
  title: string;
  releaseYear: number;
  genres: string[];
  director: string;
  actors: string[];
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

// What a client may send: everything except the dates, which Mongoose sets.
export type MovieFields = Omit<IMovie, 'createdAt' | 'updatedAt'>;

export const GENRES: readonly string[] = [
  'Action',
  'Adventure',
  'Animation',
  'Biography',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Musical',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Sport',
  'Thriller',
  'War',
  'Western',
];

// Strength 2 ignores letter case, so "Heat" and "HEAT" count as the same title.
export const TITLE_COLLATION = { locale: 'en', strength: 2 } as const;

const isValidYear = (year: number): boolean =>
  Number.isInteger(year) && year >= 1888 && year <= new Date().getFullYear() + 5;

const areValidGenres = (genres: string[]): boolean =>
  genres.length > 0 && genres.every((genre) => GENRES.includes(genre));

const areValidActors = (actors: string[]): boolean =>
  actors.length >= 2 &&
  actors.length <= 50 &&
  actors.every((name) => name.length >= 1 && name.length <= 100) &&
  new Set(actors.map((name) => name.toLowerCase())).size === actors.length;

interface RequiredText {
  type: typeof String;
  required: [true, string];
  trim: true;
  maxlength: [number, string];
}

// Clear messages for the client, instead of Mongoose's "Path `title` is required."
const requiredText = (name: string, max: number): RequiredText => ({
  type: String,
  required: [true, `${name} is required`],
  trim: true,
  maxlength: [max, `${name} must be up to ${String(max)} characters`],
});

const movieSchema = new Schema<IMovie>(
  {
    title: requiredText('title', 200),
    releaseYear: {
      type: Number,
      required: [true, 'releaseYear is required'],
      validate: {
        validator: isValidYear,
        message: 'releaseYear must be a whole number from 1888 to 5 years from now',
      },
    },
    genres: {
      type: [{ type: String, trim: true }],
      validate: {
        validator: areValidGenres,
        message: `genres must have at least 1 value, each one of: ${GENRES.join(', ')}`,
      },
    },
    director: requiredText('director', 100),
    actors: {
      type: [{ type: String, trim: true }],
      validate: {
        validator: areValidActors,
        message: 'actors must have 2 to 50 different names, up to 100 characters each',
      },
    },
    description: requiredText('description', 2000),
  },
  { timestamps: true, versionKey: false }, // versionKey: false means no __v field
);

// Unique: MongoDB itself blocks a second movie with the same title and year.
movieSchema.index({ title: 1, releaseYear: 1 }, { unique: true, collation: TITLE_COLLATION });

export const Movie: Model<IMovie> = model<IMovie>('Movie', movieSchema);
