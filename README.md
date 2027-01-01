# 🎵 MusicVault

**Your Music. Your Library. Your Freedom.**

MusicVault is an offline-first music player built as a Progressive Web App (PWA). It lets you organize, manage, and enjoy your personal music collection without relying on music streaming services or cloud storage.

Designed for desktop and mobile, MusicVault aims to provide a clean, modern music-listening experience while keeping your music and personal library under your control.

---

## ✨ Features

- 🎧 **Offline Music Playback** – Listen to your locally stored music.
- 📁 **Music Import** – Import audio files from your device.
- 📚 **Music Library** – Organize songs, albums, and artists.
- ❤️ **Favorites** – Keep your favorite tracks together.
- 🎼 **Playlists** – Create and manage custom playlists.
- 🔍 **Smart Search** – Quickly find songs in your collection.
- 🎚️ **Audio Controls** – Playback, volume, shuffle, repeat, and seeking.
- 📱 **Mobile Friendly** – Responsive interface for phones, tablets, and desktops.
- 🌐 **Progressive Web App** – Install MusicVault on supported devices.
- ⚡ **Offline Access** – Open the app without an internet connection after its initial setup and caching.
- 🔒 **Privacy Focused** – No music streaming, user accounts, or cloud music uploads.

---

## 🛠️ Tech Stack

| Technology | Purpose |
| :--- | :--- |
| React | User interface |
| TypeScript | Type safety |
| Vite | Development and build tooling |
| PWA / Workbox | Offline support and installation |
| IndexedDB / Dexie.js | Local music library storage |
| Web Audio API | Audio processing |
| Media Session API | Media controls where supported |
| CSS | Responsive styling |
| Lucide Icons | Interface icons |

---

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:
- [Node.js](https://nodejs.org/)
- npm
- Git

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/MusicVault.git
   ```
2. Open the project directory:
   ```bash
   cd MusicVault
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open the local URL displayed in your terminal.

### Production Build

Build the application:
```bash
npm run build
```

Preview the production build:
```bash
npm run preview
```

---

## 📱 Platform Support

| Platform | Support |
| :--- | :--- |
| Windows | Supported browsers |
| Android | Supported browsers and PWA installation |
| iPhone | Safari PWA support |
| iPad | Safari PWA support |
| Linux | Supported browsers |
| macOS | Supported browsers |

> **Note:** Some capabilities, including folder importing, background playback, lock-screen controls, and persistent local storage, depend on browser and operating-system support.

---

## 🔐 Privacy & Security

MusicVault is designed with privacy in mind:
- No music uploads to external servers.
- No mandatory user accounts.
- No cloud music synchronization.
- No unnecessary analytics or tracking.
- Local library data is stored using browser storage.
- Imported music remains under the user's control.

> **Important:** Browser storage is not equivalent to encrypted storage. Other people with access to your device or browser profile may be able to access local application data.

---

## 📴 Offline Support

MusicVault uses Progressive Web App technology to make its application interface available offline after the initial online visit and successful caching.

Your music library is managed separately from application assets. Imported music should not be placed in the service worker's application cache.

---

## 🗺️ Project Roadmap

- Complete music library management
- Improve metadata and album artwork handling
- Playlist management
- Advanced equalizer
- Crossfade and gapless playback where supported
- Lyrics support
- Sleep timer
- Improved mobile experience
- Enhanced offline reliability
- Security and performance improvements

*Roadmap items may change as development progresses.*

---

## 🤝 Contributing

Contributions, suggestions, and bug reports are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test your changes.
5. Submit a pull request.

Please avoid committing personal music files, credentials, `.env` files, or private data.

---

## 📄 License

This project is currently distributed under the license specified in the repository's `LICENSE` file.
If no license file exists yet, all rights remain reserved by the copyright holder.

<p align="center">
  <strong>Made with ❤️ for music lovers.</strong><br/>
  <i>MusicVault — Your music, your way.</i>
</p>
