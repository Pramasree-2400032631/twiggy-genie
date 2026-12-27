
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "https://twiggy-genie-api-37j9.onrender.com";

type Message = {
  role: "user" | "assistant";
  text: string;
};

type CartItem = {
  dish_id: string;
  dish_name: string;
  restaurant_name: string;
  quantity: number;
  unit_price: number;
  item_total: number;
};

type Cart = {
  items: CartItem[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  total: number;
};

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      text: "Hey there! 👋 I'm Twiggy Genie. What would you love to eat today?",
    },
  ]);

  const [token, setToken] = useState("");
  const [conversationId] = useState(() => crypto.randomUUID());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cart, setCart] = useState<Cart | null>(null);

  async function createProfile() {
    const response = await fetch(`${API_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: {
          diet: "veg",
          allergens: [],
          city: "Bengaluru",
          budget: 500,
        },
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.token) {
      throw new Error(data.error || "Could not create your profile.");
    }

    setToken(data.token);
    return data.token as string;
  }

  async function refreshCart(activeToken: string) {
    const response = await fetch(`${API_URL}/api/cart`, {
      headers: {
        Authorization: `Bearer ${activeToken}`,
      },
    });

    if (!response.ok) {
      throw new Error("Could not load your cart.");
    }

    const data = await response.json();
    setCart(data);
  }

  async function sendMessage(text = message) {
    const userMessage = text.trim();

    if (!userMessage || loading) return;

    setMessage("");
    setError("");

    setMessages((previous) => [
      ...previous,
      { role: "user", text: userMessage },
    ]);

    setLoading(true);

    try {
      const activeToken = token || await createProfile();

      const response = await fetch(`${API_URL}/api/agent/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({
          message: userMessage,
          conversationId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "The assistant could not respond.");
      }

      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: data.reply },
      ]);

      await refreshCart(activeToken);
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Something went wrong.";

      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="navbar">
        <div className="logo">🍃 Twiggy Genie</div>
        <span className="status">● AI Assistant Online</span>
      </header>

      <main className="main">
        <section className="hero">
          <p className="eyebrow">YOUR PERSONAL FOOD ASSISTANT</p>
          <h1>Cravings? Consider them handled.</h1>
          <p>
            Tell Twiggy Genie what you're craving.
            Discover restaurants, explore menus and order through conversation.
          </p>
        </section>

        <div className="workspace">
          <section className="chat-card">
            <div className="chat-heading">
              <div>
                <h2>Chat with Twiggy</h2>
                <p>Your AI-powered food companion</p>
              </div>
              <span className="avatar">🍃</span>
            </div>

            <div className="messages">
              {messages.map((item, index) => (
                <div
                  key={index}
                  className={
                    item.role === "user" ? "user-message" : "bot-message"
                  }
                >
                  {item.role === "assistant" ? (
                    <ReactMarkdown>{item.text}</ReactMarkdown>
                  ) : (
                    item.text
                  )}
                </div>
              ))}

              {loading && (
                <div className="bot-message">Twiggy is thinking...</div>
              )}
            </div>

            {error && <p className="error-message">{error}</p>}

            <div className="suggestions">
              <button
                disabled={loading}
                onClick={() => void sendMessage("Find vegetarian restaurants in Bengaluru")}
              >
                🥗 Find veg food
              </button>

              <button
                disabled={loading}
                onClick={() => void sendMessage("Show me Jain-friendly food")}
              >
                🌿 Jain food
              </button>

              <button
                disabled={loading}
                onClick={() => void sendMessage("Find food under ₹300")}
              >
                💰 Under ₹300
              </button>
            </div>

            <form
              className="chat-input"
              onSubmit={(event) => {
                event.preventDefault();
                void sendMessage();
              }}
            >
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Tell me what you're craving..."
                disabled={loading}
              />

              <button type="submit" disabled={loading || !message.trim()}>
                {loading ? "Wait..." : "Send ↗"}
              </button>
            </form>

            <p className="disclaimer">
              Powered by Gemini AI and Model Context Protocol
            </p>
          </section>

          <aside className="cart-card">
            <div className="cart-heading">
              <h2>🛒 Your Cart</h2>
              <span>{cart?.item_count ?? 0} items</span>
            </div>

            {!cart || cart.items.length === 0 ? (
              <div className="empty-cart">
                <span>🥗</span>
                <p>Your cart is waiting!</p>
                <small>Ask Twiggy to add something delicious.</small>
              </div>
            ) : (
              <>
                {cart.items.map((item) => (
                  <div className="cart-item" key={item.dish_id}>
                    <div>
                      <strong>{item.dish_name}</strong>
                      <small>{item.restaurant_name}</small>
                      <small>Quantity: {item.quantity}</small>
                    </div>
                    <strong>₹{item.item_total}</strong>
                  </div>
                ))}

                <div className="cart-total">
                  <div>
                    <span>Subtotal</span>
                    <span>₹{cart.subtotal}</span>
                  </div>
                  <div>
                    <span>Delivery fee</span>
                    <span>₹{cart.delivery_fee}</span>
                  </div>
                  <div className="grand-total">
                    <strong>Total</strong>
                    <strong>₹{cart.total}</strong>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

export default App;
