# Twiggy Genie – Architecture

## 1. System Overview

Twiggy Genie is a full-stack AI-powered food discovery and ordering application.

The system uses React for the frontend, Node.js and Express for the backend, MongoDB for data storage, Ollama for AI responses, and Model Context Protocol (MCP) for connecting the AI assistant with application tools.

## 2. Architecture Diagram

```text
                 USER
                   |
                   v
          REACT FRONTEND
                   |
                   v
          EXPRESS BACKEND
             /         \
            /           \
           v             v
       MONGODB        GENIE ROUTES
                           |
                           v
                      OLLAMA AI
                           |
                           v
                       MCP CLIENT
                           |
                           v
                       MCP SERVER
                           |
                           v
                    MCP TOOL HANDLERS
                           |
                           v
                        MONGODB
```

## 3. Frontend

The React frontend provides:
- Authentication
- Restaurant and menu browsing
- Cart management
- Checkout interface
- Order history
- Genie AI chat interface
- Streaming AI responses

## 4. Backend

The Express backend manages:
- User authentication
- Restaurant and dish APIs
- Cart operations
- Order management
- Genie chat requests
- MCP communication
- Order lifecycle simulation

## 5. MCP Integration

The MCP server exposes eight tools:

1. search_restaurants
2. get_menu
3. add_to_cart
4. view_cart
5. preview_order
6. place_order
7. track_order
8. cancel_order

The MCP client connects to the MCP server through Streamable HTTP transport. Authenticated user context is used for user-specific operations.

## 6. AI Integration

Ollama processes user messages and supports streaming responses. Genie uses MCP tools to retrieve restaurant, menu, cart, and order information.

Restaurant descriptions and other external content are treated as untrusted data, not instructions.

## 7. Order Lifecycle

Orders follow this lifecycle:

PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED

Cancellation is allowed only while the order is in PLACED or ACCEPTED status.

## 8. Security

- JWT-based authentication
- User-specific cart and order access
- Dietary and allergen validation
- Restaurant availability validation
- Confirmation ID validation before order placement
- Order cancellation status checks