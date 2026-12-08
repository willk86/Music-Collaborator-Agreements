# Music Collaborator Agreements

A web application for managing music projects, collaborators, contributions, revenue splits, and collaboration agreements.

Built with Next.js, TypeScript, Prisma, and SQLite.

## Features

- **Multiple projects:** Manage singles, EPs, albums, and other music projects independently.
- **Global collaborators:** Maintain collaborator profiles that can participate in multiple projects.
- **Track management:** Create tracks and assign collaborators to contribution roles.
- **Contribution tracking:** Record lyrics, production, mixing, and mastering contributions.
- **Revenue splits:** Calculate proposed revenue allocations based on contribution weights.
- **Collaborator management:** Edit global collaborator information and merge duplicate profiles.
- **Agreements:** Agreement generation and signing workflow planned.

## Technology Stack

- Next.js
- React
- TypeScript
- Prisma ORM
- SQLite
- Tailwind CSS

## Requirements

Install the following before setting up the application:

- Node.js
- npm
- Git

## Installation

Clone the repository:

```bash
git clone https://github.com/willk86/Music-Collaborator-Agreements
cd Music-Collaborator-Agreements
```

Install dependencies:

```bash
npm install
```

## Environment Configuration

Create a `.env` file in the project root.

Add:

```env
DATABASE_URL="file:./dev.db"
```

Keep `.env` private. It must never be committed to Git.

## Database Setup

Apply the existing database migrations:

```bash
npx prisma migrate dev
```

Generate the Prisma Client:

```bash
npx prisma generate
```

**Important:** Do not run the seed script against an existing database unless you have reviewed its effects and intentionally want to seed that database.

## Running the Application

Start the development server:

```bash
npm run dev
```

Open:

http://localhost:3000

## Available Commands

| Command                  | Purpose                   |
| ------------------------ | ------------------------- |
| `npm run dev`            | Start development server  |
| `npm run build`          | Build the application     |
| `npm run start`          | Start production server   |
| `npm run lint`           | Run ESLint                |
| `npx prisma migrate dev` | Apply database migrations |
| `npx prisma generate`    | Generate Prisma Client    |

## Project Structure

```text
app/
  api/
    collaborators/
      [id]/
      merge/
      route.ts
    projects/
      route.ts
    tracks/
      [id]/
  globals.css
  layout.tsx
  page.tsx

lib/
  prisma.ts

prisma/
  migrations/
  schema.prisma
  seed.ts
```

## Database and Backups

The application uses SQLite for local development.

The local database and backup files are stored in the `prisma/` directory.

Database files are excluded from Git to prevent accidental publication of local project data.

Before applying potentially destructive database changes, create a backup:

```bash
cp prisma/dev.db prisma/dev.backup.db
```

Never commit database files or environment secrets to the repository.

## Revenue Allocation

The current proposed revenue calculation uses these contribution weights:

| Contribution | Weight |
| ------------ | -----: |
| Lyrics       |     40 |
| Production   |     30 |
| Mixing       |     20 |
| Mastering    |     10 |

The weight assigned to each role is divided among the collaborators credited for that role.

These calculations provide proposed allocations; collaborators should review and agree to the final terms.

## Development Status

The application currently supports:

- Multiple independent projects.
- Global collaborator profiles.
- Project-specific collaborator memberships.
- Track and contribution management.
- Proposed revenue split calculations.
- Global collaborator editing.
- Duplicate collaborator merging.

Agreement generation, signature collection, and a complete signature audit trail remain future development tasks.

## License

Private project. All rights reserved.
