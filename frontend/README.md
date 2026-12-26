# Twiggy Genie – Frontend

Twiggy Genie is an AI-powered food discovery and ordering interface built using React and Vite. It connects with the Twiggy Commerce backend and allows users to interact with Genie through a chat interface.

## Tech Stack

- React.js
- Vite
- JavaScript
- CSS
- Fetch API
- MCP-powered Genie chat

## Features

- User registration and login
- Restaurant and food browsing
- Add items to cart
- Cart management
- Checkout interface
- Order history
- AI-powered Genie chat
- Streaming responses from Genie
- MCP tool-call display
- Live cart updates

## Installation

1. Open the frontend directory.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open the local URL displayed in the terminal.

## Backend Connection

The frontend communicates with the backend API running at:

`http://localhost:5000/api`

Make sure the backend server is running before using the application.

## Build

To create a production build:

```bash
npm run build
```

To preview the production build:

```bash
npm run preview
```

## Project Status

Frontend development and Genie streaming integration are implemented. Features should be tested with the local backend before deployment.