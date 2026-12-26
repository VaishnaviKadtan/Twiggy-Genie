# Twiggy Genie – AI-Powered Food Ordering Assistant

Twiggy Genie is an AI-powered food discovery and ordering application built using the MERN stack and Model Context Protocol (MCP).

It allows users to interact with an AI assistant to discover restaurants, explore menus, manage carts, preview orders, and track order status.

## Tech Stack

- Frontend: React.js, Vite, CSS
- Backend: Node.js, Express.js
- Database: MongoDB
- AI: Ollama
- AI Integration: Model Context Protocol (MCP)
- Authentication: JWT

## Features

- User registration and login
- Restaurant search by city
- Menu browsing
- Add items to cart
- View cart and calculate totals
- Order preview with confirmation ID
- Order tracking
- Order cancellation with status validation
- Streaming Genie chat responses
- MCP tool integration
- Order lifecycle simulator

## MCP Tools

The MCP server provides the following tools:

1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order`
6. `place_order`
7. `track_order`
8. `cancel_order`

## Order Lifecycle

The order lifecycle simulator supports:

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

Cancellation is permitted only for orders in `PLACED` or `ACCEPTED` status.

## Project Structure

```text
Twiggy/
├── backend/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── mcp/
│   ├── server.js
│   └── mcpRoutes.js
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── README.md
│
└── README.md
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd Twiggy
```

### 2. Backend setup

```bash
cd backend
npm install
```

Create a `.env` file in the backend directory:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
```

Add any other environment variables required by your implementation. Never commit `.env` or secrets to GitHub.

Start the backend:

```bash
npm start
```

### 3. Frontend setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed by Vite.

## API and MCP

The backend API runs locally on port `5000`.

MCP endpoint:

`POST /mcp`

The MCP endpoint uses bearer-token authentication and Streamable HTTP transport.

## Security and Guardrails

- JWT authentication protects user-specific operations.
- Restaurant descriptions are treated as untrusted data.
- Dietary preferences and allergen restrictions are validated.
- Closed restaurants cannot accept orders.
- Order placement requires a valid confirmation.
- Order cancellation is restricted by order status.

## Testing

The following features have been manually tested in the local development environment:

- MCP server initialization and tool listing
- Restaurant search
- Menu retrieval
- Cart operations
- Order preview
- Order tracking
- Cancellation validation
- All four order lifecycle transitions

Actual order placement has not been included in the manual test results.

## Evaluation

Evaluation using the provided `intents.json` dataset is part of the project testing. Add measured results for at least 25 end-to-end intents here after running the evaluation script.

Include:
- Number of test intents
- Successful intents
- Constraint violations
- Average tool calls
- Average latency
- Estimated cost

Do not report unmeasured results.

## License

This project was developed as part of the India AI Open Round 2 AI Engineer Build assignment.