
import { useEffect, useState } from "react";
import "./App.css";

const API_URL = "http://localhost:5000/api";

function App() {
  // Authentication
  const [token, setToken] = useState(
    () => localStorage.getItem("tg_token") || ""
  );

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("tg_user")) || null;
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState("login");
  const [authData, setAuthData] = useState({
    name: "",
    email: "",
    password: ""
  });

  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Food and Cart
  const [foods, setFoods] = useState([]);
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Checkout
  const [showCheckout, setShowCheckout] = useState(false);
  const [order, setOrder] = useState(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");

  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
    address: ""
  });

  // My Orders
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [myOrders, setMyOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  // AI Food Recommendation
  const [preference, setPreference] = useState("");
  const [recommendations, setRecommendations] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  // GENIE CHAT
  const [genieMessages, setGenieMessages] = useState([]);
  const [genieInput, setGenieInput] = useState("");
  const [genieLoading, setGenieLoading] = useState(false);
  const [genieError, setGenieError] = useState("");
  const [genieToolCalls, setGenieToolCalls] = useState([]);
  const [genieCart, setGenieCart] = useState([]);
  const [genieCartTotal, setGenieCartTotal] = useState(0);
  const [genieCartLoading, setGenieCartLoading] = useState(false);
  const [genieConfirmationId, setGenieConfirmationId] = useState("");

  // Fetch Food Items
  useEffect(() => {
    fetch(`${API_URL}/foods`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to fetch food items");
        }
        return response.json();
      })
      .then((data) => {
        setFoods(data);
        setLoading(false);
      })
      .catch((error) => {
        setError(error.message);
        setLoading(false);
      });
  }, []);

  // Fetch Genie MCP Cart
  const fetchGenieCart = async () => {
    if (!token) return;

    try {
      setGenieCartLoading(true);

      const response = await fetch(`${API_URL}/cart`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not fetch Genie cart");
      }

      setGenieCart(data.items || []);
      setGenieCartTotal(Number(data.totalAmount) || 0);
    } catch (error) {
      setGenieError(error.message);
    } finally {
      setGenieCartLoading(false);
    }
  };

  // Load Genie Cart after Login
  useEffect(() => {
    if (token) {
      fetchGenieCart();
    }
  }, [token]);

  // Authentication Input
  const handleAuthChange = (event) => {
    const { name, value } = event.target;

    setAuthData((previous) => ({
      ...previous,
      [name]: value
    }));
  };

  // Signup and Login
  const handleAuthSubmit = async (event) => {
    event.preventDefault();

    setAuthError("");
    setAuthSuccess("");

    try {
      setAuthLoading(true);

      const endpoint =
        authMode === "signup" ? "signup" : "login";

      const response = await fetch(
        `${API_URL}/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(authData)
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed");
      }

      if (authMode === "signup") {
        setAuthSuccess("Signup successful! Please login.");
        setAuthMode("login");

        setAuthData({
          name: "",
          email: authData.email,
          password: ""
        });
      } else {
        localStorage.setItem("tg_token", data.token);
        localStorage.setItem("tg_user", JSON.stringify(data.user));

        setToken(data.token);
        setUser(data.user);

        setCustomer((previous) => ({
          ...previous,
          name: data.user.name
        }));

        setAuthData({
          name: "",
          email: "",
          password: ""
        });
      }
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Logout
  const handleLogout = () => {
    localStorage.removeItem("tg_token");
    localStorage.removeItem("tg_user");

    setToken("");
    setUser(null);
    setCart([]);
    setOrder(null);
    setShowCheckout(false);
    setShowMyOrders(false);
    setMyOrders([]);

    setGenieMessages([]);
    setGenieInput("");
    setGenieToolCalls([]);
    setGenieCart([]);
    setGenieCartTotal(0);
    setGenieConfirmationId("");
    setGenieError("");

    setCustomer({
      name: "",
      phone: "",
      address: ""
    });

    setAuthMode("login");
    setAuthError("");
    setAuthSuccess("");
  };

  // Extract Confirmation ID
  const extractConfirmationId = (reply) => {
    const match = reply.match(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i
    );

    if (match) {
      setGenieConfirmationId(match[0]);
    }
  };

  // Update Current Assistant Message
  const updateAssistantMessage = (messageIndex, content) => {
    setGenieMessages((previous) =>
      previous.map((item, index) =>
        index === messageIndex
          ? { ...item, content }
          : item
      )
    );
  };

  // Process SSE Event
  const processGenieEvent = (
    payload,
    messageIndex,
    currentReply
  ) => {
    let updatedReply = currentReply;

    if (payload.type === "token") {
      const tokenContent = payload.content || "";

      updatedReply += tokenContent;

      updateAssistantMessage(messageIndex, updatedReply);
    }

    if (payload.type === "toolCalls") {
      setGenieToolCalls(payload.toolCalls || []);
    }

    if (payload.type === "error") {
      throw new Error(payload.message || "Genie streaming error");
    }

    if (payload.type === "done") {
      if (typeof payload.reply === "string") {
        updatedReply = payload.reply;
        updateAssistantMessage(messageIndex, updatedReply);
      }

      if (payload.toolCalls) {
        setGenieToolCalls(payload.toolCalls);
      }
    }

    return updatedReply;
  };

  // Parse SSE Data
  const processSSEBlock = (
    block,
    messageIndex,
    currentReply
  ) => {
    const lines = block.split("\n");

    let updatedReply = currentReply;

    for (const line of lines) {
      if (!line.startsWith("data:")) {
        continue;
      }

      const jsonText = line.slice(5).trim();

      if (!jsonText) {
        continue;
      }

      const payload = JSON.parse(jsonText);

      updatedReply = processGenieEvent(
        payload,
        messageIndex,
        updatedReply
      );
    }

    return updatedReply;
  };

  // GENIE CHAT API WITH SSE STREAMING
  const sendGenieMessage = async (messageText) => {
    const message = messageText.trim();

    if (!message || !token || genieLoading) {
      return;
    }

    setGenieError("");
    setGenieLoading(true);
    setGenieConfirmationId("");
    setGenieToolCalls([]);

    const updatedMessages = [
      ...genieMessages,
      {
        role: "user",
        content: message
      }
    ];

    setGenieMessages(updatedMessages);
    setGenieInput("");

    // Assistant message placeholder
    const assistantMessageIndex = updatedMessages.length;

    setGenieMessages((previous) => [
      ...previous,
      {
        role: "assistant",
        content: ""
      }
    ]);

    let finalReply = "";

    try {
      const history = updatedMessages.slice(0, -1).map((item) => ({
        role: item.role,
        content: item.content
      }));

      const response = await fetch(`${API_URL}/genie/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          Accept: "application/json, text/event-stream"
        },
        body: JSON.stringify({
          message,
          history
        })
      });

      if (!response.ok) {
        let errorData = {};

        try {
          errorData = await response.json();
        } catch {
          // Ignore invalid error JSON
        }

        throw new Error(
          errorData.message ||
          errorData.error ||
          "Genie Chat request failed"
        );
      }

      const contentType =
        response.headers.get("content-type") || "";

      // ---------------------------------
      // SSE STREAMING RESPONSE
      // ---------------------------------
      if (contentType.includes("text/event-stream")) {
        if (!response.body) {
          throw new Error("Streaming response body is unavailable.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, {
            stream: true
          });

          const events = buffer.split("\n\n");

          buffer = events.pop() || "";

          for (const eventBlock of events) {
            if (!eventBlock.trim()) {
              continue;
            }

            finalReply = processSSEBlock(
              eventBlock,
              assistantMessageIndex,
              finalReply
            );
          }
        }

        // Process remaining data
        buffer += decoder.decode();

        if (buffer.trim()) {
          finalReply = processSSEBlock(
            buffer,
            assistantMessageIndex,
            finalReply
          );
        }

        if (!finalReply.trim()) {
          throw new Error("Genie returned an empty response.");
        }
      }

      // ---------------------------------
      // NORMAL JSON RESPONSE
      // ---------------------------------
      else {
        const data = await response.json();

        const reply =
          data.reply || "Genie could not generate a response.";

        finalReply = reply;

        updateAssistantMessage(
          assistantMessageIndex,
          reply
        );

        setGenieToolCalls(data.toolCalls || []);
      }

      // Extract confirmation ID
      extractConfirmationId(finalReply);

      // Refresh cart after Genie actions
      await fetchGenieCart();

    } catch (error) {
      console.error("Genie Chat Error:", error);

      setGenieError(error.message);

      updateAssistantMessage(
        assistantMessageIndex,
        finalReply
          ? `${finalReply}\n\nError: ${error.message}`
          : `Sorry, something went wrong: ${error.message}`
      );

    } finally {
      setGenieLoading(false);
    }
  };

  // Send Chat Message
  const handleGenieSubmit = (event) => {
    event.preventDefault();

    sendGenieMessage(genieInput);
  };

  // Explicit User Confirmation
  const handleGenieConfirmation = () => {
    if (!genieConfirmationId || genieLoading) {
      return;
    }

    const confirmationMessage = `YES ${genieConfirmationId}`;

    sendGenieMessage(confirmationMessage);
  };

  // Add to Normal Cart
  const addToCart = (food) => {
    setCart((previousCart) => {
      const existingFood = previousCart.find(
        (item) => item._id === food._id
      );

      if (existingFood) {
        return previousCart.map((item) =>
          item._id === food._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...previousCart, { ...food, quantity: 1 }];
    });
  };

  // Increase Quantity
  const increaseQuantity = (id) => {
    setCart((previousCart) =>
      previousCart.map((item) =>
        item._id === id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      )
    );
  };

  // Decrease Quantity
  const decreaseQuantity = (id) => {
    setCart((previousCart) =>
      previousCart
        .map((item) =>
          item._id === id
            ? { ...item, quantity: item.quantity - 1 }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  // Remove Item
  const removeFromCart = (id) => {
    setCart((previousCart) =>
      previousCart.filter((item) => item._id !== id)
    );
  };

  // Total Items
  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  // Total Price
  const totalPrice = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  // AI Food Recommendation
  const getRecommendations = async (event) => {
    event.preventDefault();

    if (!preference.trim()) {
      setAiError("Please enter your food preference.");
      return;
    }

    try {
      setAiLoading(true);
      setAiError("");
      setRecommendations([]);

      const response = await fetch(
        `${API_URL}/ai/recommend`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            preference: preference.trim()
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to get recommendations"
        );
      }

      setRecommendations(data.recommendations || []);

      if (!data.recommendations?.length) {
        setAiError(
          "No matching food found. Try another preference."
        );
      }
    } catch (error) {
      setAiError(error.message);
    } finally {
      setAiLoading(false);
    }
  };

  // Checkout
  const handleCheckout = () => {
    if (cart.length === 0) {
      alert("Your cart is empty!");
      return;
    }

    setOrderError("");
    setShowCheckout(true);
    setShowMyOrders(false);
    setOrder(null);
  };

  // Customer Input
  const handleCustomerChange = (event) => {
    const { name, value } = event.target;

    setCustomer((previous) => ({
      ...previous,
      [name]: value
    }));
  };

  // Place Normal Order
  const placeOrder = async (event) => {
    event.preventDefault();

    if (
      !customer.name.trim() ||
      !customer.phone.trim() ||
      !customer.address.trim()
    ) {
      alert("Please fill all customer details.");
      return;
    }

    if (!/^[0-9]{10}$/.test(customer.phone)) {
      alert("Please enter a valid 10-digit mobile number.");
      return;
    }

    try {
      setPlacingOrder(true);
      setOrderError("");

      const response = await fetch(
        `${API_URL}/orders`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            customer,
            items: cart.map((item) => ({
              foodId: item._id,
              quantity: item.quantity
            }))
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Order failed");
      }

      setOrder(data.order);
      setCart([]);
      setShowCheckout(false);
    } catch (error) {
      setOrderError(error.message);
    } finally {
      setPlacingOrder(false);
    }
  };

  // Fetch My Orders
  const fetchMyOrders = async () => {
    try {
      setOrdersLoading(true);
      setOrdersError("");
      setShowMyOrders(true);
      setShowCheckout(false);
      setOrder(null);

      const response = await fetch(
        `${API_URL}/orders`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to fetch orders");
      }

      setMyOrders(data);
    } catch (error) {
      setOrdersError(error.message);
    } finally {
      setOrdersLoading(false);
    }
  };

  // Back to Food Menu
  const backToMenu = () => {
    setShowMyOrders(false);
    setShowCheckout(false);
    setOrder(null);
  };

  // New Order
  const startNewOrder = () => {
    setOrder(null);
    setShowCheckout(false);
    setShowMyOrders(false);

    setCustomer({
      name: user?.name || "",
      phone: "",
      address: ""
    });

    setOrderError("");
  };

  // LOGIN / SIGNUP PAGE
  if (!token) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>🍔 Twiggy Genie</h1>
          <p>Your AI Food Ordering Assistant</p>

          <div className="auth-tabs">
            <button
              className={authMode === "login" ? "active" : ""}
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
                setAuthSuccess("");
              }}
            >
              Login
            </button>

            <button
              className={authMode === "signup" ? "active" : ""}
              onClick={() => {
                setAuthMode("signup");
                setAuthError("");
                setAuthSuccess("");
              }}
            >
              Signup
            </button>
          </div>

          <h2>
            {authMode === "login" ? "Welcome Back!" : "Create Account"}
          </h2>

          <form onSubmit={handleAuthSubmit}>
            {authMode === "signup" && (
              <>
                <label>Full Name</label>
                <input
                  type="text"
                  name="name"
                  placeholder="Enter your name"
                  value={authData.name}
                  onChange={handleAuthChange}
                  required
                />
              </>
            )}

            <label>Email Address</label>
            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              value={authData.email}
              onChange={handleAuthChange}
              required
            />

            <label>Password</label>
            <input
              type="password"
              name="password"
              placeholder="Enter your password"
              value={authData.password}
              onChange={handleAuthChange}
              minLength="6"
              required
            />

            {authError && (
              <p className="error-message">{authError}</p>
            )}

            {authSuccess && (
              <p className="success-message">{authSuccess}</p>
            )}

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={authLoading}
            >
              {authLoading
                ? "Please wait..."
                : authMode === "login"
                ? "Login"
                : "Create Account"}
            </button>
          </form>

          <p className="auth-switch">
            {authMode === "login"
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              onClick={() => {
                setAuthMode(
                  authMode === "login" ? "signup" : "login"
                );
                setAuthError("");
                setAuthSuccess("");
              }}
            >
              {authMode === "login" ? " Signup" : " Login"}
            </button>
          </p>
        </div>
      </div>
    );
  }

  // MAIN APP
  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>🍔 Twiggy Genie</h1>
          <p>Your AI Food Ordering Assistant</p>
        </div>

        <div className="header-user">
          <span>Welcome, {user?.name || "User"}!</span>

          <button
            className="my-orders-btn"
            onClick={fetchMyOrders}
          >
            My Orders
          </button>

          <button
            className="logout-btn"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </header>

      <main className="main-container">

        {/* GENIE CHAT SECTION */}
        <section className="genie-section">
          <h2>🤖 Genie AI Assistant</h2>

          <p>
            Chat with Genie using natural language.
            You can ask questions about restaurants, menus and your cart.
          </p>

          <div className="genie-chat-box">
            {genieMessages.length === 0 && (
              <div className="genie-welcome">
                <h3>Hello! Welcome to Twiggy Genie.</h3>
                <p>How can I help you today?</p>
                <p>Example: Show me vegetarian restaurants in Pune.</p>
              </div>
            )}

            {genieMessages.map((message, index) => (
              <div
                key={index}
                className={`genie-message ${message.role}`}
              >
                <strong>
                  {message.role === "user" ? "You" : "Genie"}
                </strong>

                <p>{message.content}</p>
              </div>
            ))}

            {genieLoading && (
              <div className="genie-loading">
                Genie is thinking...
              </div>
            )}
          </div>

          <form
            className="genie-chat-form"
            onSubmit={handleGenieSubmit}
          >
            <input
              type="text"
              value={genieInput}
              onChange={(event) => setGenieInput(event.target.value)}
              placeholder="Ask Genie something..."
              disabled={genieLoading}
            />

            <button
              type="submit"
              disabled={genieLoading || !genieInput.trim()}
            >
              {genieLoading ? "Sending..." : "Send"}
            </button>
          </form>

          {genieError && (
            <p className="error-message">{genieError}</p>
          )}

          {/* EXPLICIT CONFIRMATION */}
          {genieConfirmationId && (
            <div className="genie-confirmation">
              <h3>Order Preview Ready</h3>

              <p>
                Review the order preview above before proceeding.
              </p>

              <p>
                <strong>Confirmation ID:</strong>
                {" "}{genieConfirmationId}
              </p>

              <button
                type="button"
                onClick={handleGenieConfirmation}
                disabled={genieLoading}
              >
                {genieLoading
                  ? "Please wait..."
                  : "I Confirm This Preview"}
              </button>

              <p>
                This sends your explicit confirmation to the backend.
              </p>
            </div>
          )}

          {/* MCP TOOL CALLS */}
          <div className="genie-tools">
            <h3>⚙️ MCP Tool Calls</h3>

            {genieToolCalls.length === 0 ? (
              <p>No tool calls yet.</p>
            ) : (
              genieToolCalls.map((tool, index) => (
                <div className="genie-tool-card" key={index}>
                  <strong>
                    {tool.name || tool.tool || `Tool ${index + 1}`}
                  </strong>

                  <pre>
                    {JSON.stringify(tool, null, 2)}
                  </pre>
                </div>
              ))
            )}
          </div>
        </section>

        {/* LIVE MCP CART */}
        <section className="genie-cart-section">
          <div className="genie-cart-heading">
            <h2>🛒 Genie Live Cart</h2>

            <button
              type="button"
              onClick={fetchGenieCart}
              disabled={genieCartLoading}
            >
              {genieCartLoading ? "Refreshing..." : "Refresh Cart"}
            </button>
          </div>

          {genieCartLoading && (
            <p>Loading Genie cart...</p>
          )}

          {!genieCartLoading && genieCart.length === 0 && (
            <p>Your Genie cart is empty.</p>
          )}

          {genieCart.map((item, index) => (
            <div
              className="genie-cart-item"
              key={item._id || item.dishId || index}
            >
              <div>
                <h3>{item.name || item.dishId}</h3>

                <p>Dish ID: {item.dishId}</p>

                <p>
                  Quantity: {item.quantity}
                </p>

                <p>
                  Price: ₹{item.price}
                </p>
              </div>

              <strong>
                ₹{Number(item.price) * Number(item.quantity)}
              </strong>
            </div>
          ))}

          <h3 className="genie-cart-total">
            Total: ₹{genieCartTotal}
          </h3>
        </section>

        {/* FOOD MENU */}
        {!order && !showCheckout && !showMyOrders && (
          <>
            <div className="section-heading">
              <h2>Discover Our Food</h2>
              <p>Delicious food delivered to your doorstep!</p>
            </div>

            {/* AI FOOD RECOMMENDATION */}
            <section className="ai-recommendation-section">
              <h2>🤖 AI Food Recommendation Assistant</h2>

              <p>
                Tell us what you want to eat. We will suggest
                matching food items!
              </p>

              <form onSubmit={getRecommendations}>
                <input
                  type="text"
                  placeholder="Example: spicy food, pizza, burger..."
                  value={preference}
                  onChange={(event) =>
                    setPreference(event.target.value)
                  }
                />

                <button type="submit" disabled={aiLoading}>
                  {aiLoading
                    ? "Finding Food..."
                    : "Get Recommendations"}
                </button>
              </form>

              {aiError && (
                <p className="error-message">{aiError}</p>
              )}

              {recommendations.length > 0 && (
                <div className="ai-results">
                  <h3>Recommended Food For You</h3>

                  <div className="food-container">
                    {recommendations.map((food) => (
                      <div className="food-card" key={food._id}>
                        <div className="food-image-container">
                          <img
                            src={
                              food.image ||
                              "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600"
                            }
                            alt={food.name}
                            className="food-image"
                            onError={(event) => {
                              event.currentTarget.onerror = null;
                              event.currentTarget.src =
                                "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600";
                            }}
                          />
                        </div>

                        <div className="food-info">
                          <span className="food-category">
                            {food.category}
                          </span>

                          <h3>{food.name}</h3>
                          <p>{food.description}</p>

                          <div className="food-bottom">
                            <h3>₹{food.price}</h3>

                            <button
                              className="add-btn"
                              onClick={() => addToCart(food)}
                            >
                              + Add
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {loading && <p>Loading food items...</p>}
            {error && <p className="error-message">{error}</p>}

            <div className="food-container">
              {foods.map((food) => (
                <div className="food-card" key={food._id}>
                  <div className="food-image-container">
                    <img
                      src={
                        food.image ||
                        "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600"
                      }
                      alt={food.name}
                      className="food-image"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src =
                          "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600";
                      }}
                    />
                  </div>

                  <div className="food-info">
                    <span className="food-category">
                      {food.category}
                    </span>

                    <h3>{food.name}</h3>
                    <p>{food.description}</p>

                    <div className="food-bottom">
                      <h3>₹{food.price}</h3>

                      <button
                        className="add-btn"
                        onClick={() => addToCart(food)}
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* NORMAL CART */}
            <section className="cart-section">
              <h2>🛒 Your Cart ({totalItems} items)</h2>

              {cart.length === 0 ? (
                <p>Your cart is empty.</p>
              ) : (
                <>
                  {cart.map((item) => (
                    <div className="cart-item" key={item._id}>
                      <div className="cart-item-info">
                        <h3>{item.name}</h3>
                        <p>Price: ₹{item.price}</p>

                        <div className="quantity-control">
                          <button
                            onClick={() => decreaseQuantity(item._id)}
                          >
                            −
                          </button>

                          <span>{item.quantity}</span>

                          <button
                            onClick={() => increaseQuantity(item._id)}
                          >
                            +
                          </button>
                        </div>

                        <p>
                          Subtotal: ₹{item.price * item.quantity}
                        </p>
                      </div>

                      <button
                        className="remove-btn"
                        onClick={() => removeFromCart(item._id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}

                  <h2 className="total-price">
                    Total: ₹{totalPrice}
                  </h2>

                  <button
                    className="checkout-btn"
                    onClick={handleCheckout}
                  >
                    Proceed to Checkout
                  </button>
                </>
              )}
            </section>
          </>
        )}

        {/* CHECKOUT FORM */}
        {showCheckout && !order && (
          <section className="checkout-section">
            <h2>Customer Details</h2>

            <form onSubmit={placeOrder}>
              <label>Full Name</label>
              <input
                type="text"
                name="name"
                placeholder="Enter your full name"
                value={customer.name}
                onChange={handleCustomerChange}
                required
              />

              <label>Mobile Number</label>
              <input
                type="tel"
                name="phone"
                placeholder="Enter 10 digit mobile number"
                value={customer.phone}
                onChange={handleCustomerChange}
                maxLength="10"
                required
              />

              <label>Delivery Address</label>
              <textarea
                name="address"
                placeholder="Enter your delivery address"
                value={customer.address}
                onChange={handleCustomerChange}
                required
              />

              <h3>Order Total: ₹{totalPrice}</h3>

              <button
                type="submit"
                className="checkout-btn"
                disabled={placingOrder}
              >
                {placingOrder ? "Placing Order..." : "Place Order"}
              </button>

              {orderError && (
                <p className="error-message">{orderError}</p>
              )}

              <button
                type="button"
                className="back-btn"
                onClick={() => setShowCheckout(false)}
              >
                Back to Cart
              </button>
            </form>
          </section>
        )}

        {/* ORDER CONFIRMATION */}
        {order && (
          <section className="checkout-section confirmation">
            <div className="success-icon">✓</div>

            <h2>Order Confirmed!</h2>
            <p>Your order has been placed successfully.</p>

            <h3>
              Order ID: TG{order._id.slice(-6).toUpperCase()}
            </h3>

            <div className="order-details">
              <p><strong>Name:</strong> {order.customer.name}</p>
              <p><strong>Mobile:</strong> {order.customer.phone}</p>
              <p><strong>Address:</strong> {order.customer.address}</p>

              <h3>Ordered Items</h3>

              {order.items.map((item) => (
                <p key={item.foodId}>
                  {item.name} × {item.quantity} = ₹
                  {item.price * item.quantity}
                </p>
              ))}

              <h2>Total Amount: ₹{order.totalAmount}</h2>
              <p>Order Status: {order.orderStatus}</p>

              <p>
                Order Date:{" "}
                {new Date(order.createdAt).toLocaleString()}
              </p>
            </div>

            <button
              className="checkout-btn"
              onClick={startNewOrder}
            >
              Start New Order
            </button>

            <button
              className="back-btn"
              onClick={fetchMyOrders}
            >
              View My Orders
            </button>
          </section>
        )}

        {/* MY ORDERS PAGE */}
        {showMyOrders && (
          <section className="my-orders-section">
            <h2>📦 My Orders</h2>
            <p>View your previous food orders here.</p>

            {ordersLoading && (
              <p>Loading your orders...</p>
            )}

            {ordersError && (
              <p className="error-message">{ordersError}</p>
            )}

            {!ordersLoading &&
              !ordersError &&
              myOrders.length === 0 && (
                <p>You haven't placed any orders yet.</p>
              )}

            {!ordersLoading &&
              myOrders.map((myOrder) => (
                <div className="my-order-card" key={myOrder._id}>
                  <div className="my-order-header">
                    <h3>
                      Order ID: TG{myOrder._id.slice(-6).toUpperCase()}
                    </h3>

                    <span className="order-status">
                      {myOrder.orderStatus}
                    </span>
                  </div>

                  <p>
                    <strong>Order Date:</strong>{" "}
                    {new Date(myOrder.createdAt).toLocaleString()}
                  </p>

                  <p>
                    <strong>Name:</strong> {myOrder.customer.name}
                  </p>

                  <p>
                    <strong>Ordered Items:</strong>
                  </p>

                  <div className="my-order-items">
                    {myOrder.items.map((item, index) => (
                      <p key={`${item.foodId}-${index}`}>
                        {item.name} × {item.quantity} = ₹
                        {item.price * item.quantity}
                      </p>
                    ))}
                  </div>

                  <h3 className="my-order-total">
                    Total Amount: ₹{myOrder.totalAmount}
                  </h3>
                </div>
              ))}

            <button
              className="back-btn"
              onClick={backToMenu}
            >
              ← Back to Menu
            </button>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
