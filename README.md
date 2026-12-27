Gallery Service

## PL

Platforma do udostępniania galerii zdjęć dla klientów z panelem administracyjnym, ochroną hasłem, pobieraniem oryginałów w pełnej jakości (oraz archiwów ZIP) i narzędziem CLI do masowego importu.

Funkcjonalności

Galerie publiczne i prywatne — dostęp do albumów prywatnych zabezpieczony hasłem (hashowanie scrypt) i wersjonowaniem sesji (passwordVersion). Zmiana hasła automatycznie wylogowuje stare sesje.

Panel administracyjny (/admin) — ciemny motyw, tworzenie i usuwanie albumów, zarządzanie widocznością, hasłem oraz okładką albumu, upload zdjęć (plik po pliku z postępem), masowe zaznaczanie i usuwanie.

Oryginały 1:1 — oryginalne pliki zapisywane są bez skalowania, rekompresji i utraty metadanych. Równolegle generowane są miniatury (_480.webp) oraz podglądy (_1600.webp).

Pobieranie zdjęć i ZIP — bezpieczne strumieniowanie pojedynczych zdjęć oraz pakowanie całych albumów lub zaznaczonych pozycji do archiwum ZIP.

Bezpieczny lokalny storage — pliki przechowywane poza katalogiem public/ (domyślnie ../srv/gallery-data), z walidacją ścieżek (resolveSafePath) chroniącą przed path traversal.

CLI do masowego importu (ingest.ts) — szybki import dużych paczek zdjęć z dowolnego lokalnego katalogu z pominięciem duplikatów i zachowaniem kolejności (sortOrder).

Technologie

Framework: Next.js (App Router) + React + TypeScript

Baza danych: SQLite (better-sqlite3) + Drizzle ORM

Stylizacja: Tailwind CSS (dark mode)

Autoryzacja: scrypt + ciasteczka HttpOnly

Storage: Własny provider lokalny (LocalStorageProvider z atomowym zapisem i strumieniowaniem)

Konfiguracja środowiska

Utwórz plik .env.local w głównym katalogu projektu:

# Tajny klucz do podpisywania sesji (np. losowy ciąg hex)
SESSION_SECRET=twoj_dlugi_losowy_sekret

# Hash hasła administratora (znaki '$' zamienione na ':', aby parser .env nie ucinał wartości)
ADMIN_PASSWORD_HASH=scrypt:twoja_sol:twoj_hash

# Opcjonalna ścieżka bezwzględna do katalogu ze zdjęciami (domyślnie ../srv/gallery-data)
STORAGE_ROOT=/sciezka/poza/public/gallery-data

# Na produkcji po HTTPS zostaw true (lub usuń, jeśli wymusza to NODE_ENV=production)
COOKIE_SECURE=true


Uwaga dotycząca ADMIN_PASSWORD_HASH: Next.js przepuszcza pliki .env przez dotenv-expand, który interpretuje znak $ jako zmienną. Z tego powodu separatory $ w hashu scrypt zapisujemy w .env.local jako dwukropki : — aplikacja automatycznie przywraca $ podczas weryfikacji.

Uruchomienie lokalne

# 1. Instalacja zależności
npm install

# 2. Uruchomienie serwera deweloperskiego
npm run dev


Panel administratora dostępny jest pod adresem /admin.

Import zdjęć przez CLI (ingest.ts)

Skrypt odczytuje pliki wyłącznie z podanego katalogu (pomija podkatalogi i symlinki), generuje miniatury oraz podglądy i zapisuje oryginały bez utraty jakości.

Windows (PowerShell) — bez zapisywania hasła w historii terminala:

$env:GALLERY_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'Haslo albumu')).Password
npx tsx src/workers/ingest.ts --dir "D:\Sesje\Test" --slug sesja-test --title "Sesja testowa"
Remove-Item Env:GALLERY_PASSWORD


Linux / VPS (bash):

read -s GALLERY_PASSWORD && export GALLERY_PASSWORD
npx tsx src/workers/ingest.ts --dir /var/imports/sesja-klienta --slug sesja-klienta --title "Sesja klienta"
unset GALLERY_PASSWORD


Dostępne flagi:

--dir (wymagane) — ścieżka do folderu ze zdjęciami.

--slug (wymagane) — identyfikator w URL (a-z, 0-9, -).

--title (opcjonalne) — nazwa wyświetlana albumu.

--visibility (opcjonalne) — private (domyślnie) lub public.

--downloads (opcjonalne) — true (domyślnie) lub false.

Struktura katalogów (najważniejsze pliki)

src/
├── app/
│   ├── admin/                  # Panel administratora i widok szczegółów albumu
│   ├── api/admin/              # Chronione endpointy CRUD, uploadu i miniatur
│   ├── api/galleries/[slug]/   # Pobieranie ZIP dla klientów
│   └── g/[slug]/               # Publiczny / prywatny widok galerii
├── components/                 # PhotoGrid, AdminGalleryPhotos, AdminGalleryRow itp.
├── db/                         # Konfiguracja Drizzle ORM i schemat SQLite
├── lib/
│   ├── admin-auth.ts           # Autoryzacja panelu admina
│   ├── auth.ts                 # Autoryzacja galerii klientów (scrypt + passwordVersion)
│   └── storage/local.ts        # Bezpieczny lokalny provider plików
└── workers/
    └── ingest.ts               # Narzędzie CLI do masowego importu zdjęć


Wskazówki przed wdrożeniem na produkcję

HTTPS: ciasteczka sesji ustawiają flagę secure: true w trybie produkcyjnym, dlatego aplikacja wymaga HTTPS (inaczej przeglądarka odrzuci logowanie).

STORAGE_ROOT: ustaw ścieżkę bezwzględną poza katalogiem public/ i upewnij się, że użytkownik uruchamiający aplikację ma do niej prawa odczytu i zapisu.

Limit rozmiaru uploadu: jeśli aplikacja działa za reverse proxy (np. Nginx), zwiększ client_max_body_size (np. 50M), aby pomieścić pojedyncze pliki w pełnej rozdzielczości.

Klucze obce SQLite: relacja photos -> galleries oraz download_logs -> galleries używa onDelete: "cascade", co ułatwia spójne sprzątanie danych.


## eng

platform for sharing client photo galleries, featuring an admin dashboard, password protection, full-quality original downloads (and ZIP archives), and a CLI tool for bulk imports.

Features

Public and private galleries — private album access is protected by password (scrypt hashing) and session versioning (passwordVersion). Changing the password automatically invalidates old sessions.

Admin dashboard (/admin) — dark-mode UI for creating and deleting albums, managing visibility, passwords, and album covers, uploading photos (one by one with progress tracking), and bulk selecting/deleting photos.

1:1 Originals — original files are saved without resizing, recompression, or metadata loss. Thumbnails (_480.webp) and previews (_1600.webp) are generated alongside them.

Photo and ZIP downloads — secure streaming for individual photos as well as packaging full albums or selected items into a ZIP archive.

Secure local storage — files are stored outside the public/ directory (default ../srv/gallery-data), with path validation (resolveSafePath) protecting against path traversal.

Bulk import CLI (ingest.ts) — fast import of large photo batches from any local directory with duplicate skipping and preserved ordering (sortOrder).

Tech Stack

Framework: Next.js (App Router) + React + TypeScript

Database: SQLite (better-sqlite3) + Drizzle ORM

Styling: Tailwind CSS (dark mode)

Authentication: scrypt + HttpOnly cookies

Storage: Custom local provider (LocalStorageProvider with atomic writes and streaming)

Environment Configuration

Create a .env.local file in the project root directory:

# Secret key for signing sessions (e.g., a long random hex string)
SESSION_SECRET=your_long_random_secret

# Admin password hash ('$' characters replaced with ':' so the .env parser does not truncate the value)
ADMIN_PASSWORD_HASH=scrypt:your_salt:your_hash

# Optional absolute path to the photo storage directory (default ../srv/gallery-data)
STORAGE_ROOT=/path/outside/public/gallery-data

# Keep true on production over HTTPS (or remove if enforced by NODE_ENV=production)
COOKIE_SECURE=true


Note on ADMIN_PASSWORD_HASH: Next.js runs .env files through dotenv-expand, which interprets the $ character as a variable. For this reason, $ separators in the scrypt hash are stored as colons : in .env.local — the application automatically restores $ during verification.

Local Development

# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev


The admin dashboard is available at /admin.

Importing Photos via CLI (ingest.ts)

The script reads files only from the specified directory (skipping subdirectories and symlinks), generates thumbnails and previews, and saves originals without quality loss.

Windows (PowerShell) — without saving the password in terminal history:

$env:GALLERY_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'Album password')).Password
npx tsx src/workers/ingest.ts --dir "D:\Sessions\Test" --slug test-session --title "Test Session"
Remove-Item Env:GALLERY_PASSWORD


Linux / VPS (bash):

read -s GALLERY_PASSWORD && export GALLERY_PASSWORD
npx tsx src/workers/ingest.ts --dir /var/imports/client-session --slug client-session --title "Client Session"
unset GALLERY_PASSWORD


Available flags:

--dir (required) — path to the folder containing photos.

--slug (required) — URL identifier (a-z, 0-9, -).

--title (optional) — display name for the album.

--visibility (optional) — private (default) or public.

--downloads (optional) — true (default) or false.

Directory Structure (key files)

src/
├── app/
│   ├── admin/                  # Admin dashboard and album detail view
│   ├── api/admin/              # Protected CRUD, upload, and thumbnail endpoints
│   ├── api/galleries/[slug]/   # Client ZIP download endpoint
│   └── g/[slug]/               # Public / private gallery view
├── components/                 # PhotoGrid, AdminGalleryPhotos, AdminGalleryRow, etc.
├── db/                         # Drizzle ORM config and SQLite schema
├── lib/
│   ├── admin-auth.ts           # Admin dashboard authentication
│   ├── auth.ts                 # Client gallery authentication (scrypt + passwordVersion)
│   └── storage/local.ts        # Secure local file storage provider
└── workers/
    └── ingest.ts               # CLI tool for bulk photo imports


Production Deployment Tips

HTTPS: session cookies set the secure: true flag in production mode, so the application requires HTTPS (otherwise browsers will reject logins).

STORAGE_ROOT: set an absolute path outside the public/ directory and make sure the user running the app has read and write permissions.

Upload size limit: if running behind a reverse proxy (e.g., Nginx), increase client_max_body_size (e.g., 50M) to accommodate full-resolution individual files.

SQLite foreign keys: the photos -> galleries and download_logs -> galleries relations use onDelete: "cascade", keeping cleanup consistent.