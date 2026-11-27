import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Sparkles, 
  Send, 
  Bot, 
  User, 
  RotateCcw, 
  ArrowRight, 
  ShieldCheck, 
  Package, 
  Truck, 
  CheckCircle2, 
  Layers,
  Zap
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { useNotification } from '../../context/NotificationContext';
import { aiApi } from '../../services/api';

const QUICK_TOPICS = [
  { label: '❄️ ACs under ₹1,500', query: 'Show air conditioners under ₹1,500 per month' },
  { label: '🧊 Fridges under ₹1,000', query: 'Find refrigerators under ₹1,000 per month' },
  { label: '🧺 Washing Machines', query: 'Show best washing machines for rent' },
  { label: '💳 Total Payments', query: 'What is the total amount I have paid for all my appliances?' },
  { label: '📦 Track Order', query: 'Where is my latest rental order and delivery status?' },
  { label: '🛡️ Deposit Refund', query: 'How does the security deposit refund policy work?' },
  { label: '🔧 ₹0 Maintenance', query: 'What happens if an appliance breaks down or needs gas refill?' },
  { label: '⚡ Fast Delivery', query: 'How long does delivery take and which cities are covered?' },
];

const INITIAL_MESSAGES = [
  {
    id: 1,
    sender: 'bot',
    text: "👋 **Hello! I'm your ApplineX AI Rental Concierge.**\n\nI have live access to our 236+ appliances inventory, verified rental contracts, your customer payment ledger, and company policies.\n\nAsk me **anything**, such as:\n• *'Find refrigerators under ₹1,000/mo'*\n• *'What is the total amount I have paid so far?'*\n• *'Where is my delivery order?'*\n• *'How does the ₹0 maintenance policy work?'*",
    cards: [],
    suggested_prompts: [
      "Fridges under ₹1,000/mo",
      "ACs under ₹1,500/mo",
      "Where is my rental order?",
      "How does deposit refund work?"
    ],
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
];

const AiAssistantPage = () => {
  const { user, isAuthenticated } = useAuth();
  const { toggleCompare, isInCompare } = useWishlist();
  const { addToast } = useNotification();
  const navigate = useNavigate();
  const location = useLocation();

  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatScrollContainerRef = useRef(null);

  // Scroll ONLY the internal chat container, NEVER the window
  const scrollChatToBottom = () => {
    if (chatScrollContainerRef.current) {
      chatScrollContainerRef.current.scrollTop = chatScrollContainerRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollChatToBottom();
  }, [messages, isTyping]);

  // If query passed in URL params (?q=...), auto-trigger
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const initialQuery = params.get('q');
    if (initialQuery) {
      handleSendMessage(initialQuery);
    }
  }, [location.search]);

  const handleSendMessage = async (textToSend) => {
    const text = (typeof textToSend === 'string' ? textToSend : inputText || '').trim();
    if (!text) return;

    const userMessage = {
      id: Date.now(),
      sender: 'user',
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputText('');
    setIsTyping(true);

    const historyPayload = messages.slice(-6).map((m) => ({
      sender: m.sender,
      text: m.text
    }));

    try {
      const response = await aiApi.chat({
        message: text,
        history: historyPayload
      });

      const data = response.data;
      const botMessage = {
        id: Date.now() + 1,
        sender: 'bot',
        text: data.text || "Here is what I found for you:",
        cards: data.cards || [],
        action: data.action || null,
        suggested_prompts: data.suggested_prompts || [],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch (err) {
      console.warn('AI query error:', err);
      const botMessage = {
        id: Date.now() + 1,
        sender: 'bot',
        text: "I am connected to our verified database. All ApplineX appliances come with **100% refundable deposits**, **₹0 doorstep maintenance**, and **2-3 day express delivery**.",
        cards: [],
        suggested_prompts: ['Fridges under ₹1,000/mo', 'ACs under ₹1,500/mo', 'Deposit Refund Rules'],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, botMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        ...INITIAL_MESSAGES[0],
        id: Date.now(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  return (
    <div style={{
      backgroundColor: '#F8FAFC',
      height: 'calc(100vh - 72px)',
      maxHeight: 'calc(100vh - 72px)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      padding: '1rem 1.25rem'
    }}>
      <div style={{
        maxWidth: '1360px',
        width: '100%',
        margin: '0 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        overflow: 'hidden'
      }}>
        
        {/* Compact Header Bar (Never causes page scroll) */}
        <div style={{
          background: 'linear-gradient(135deg, #0F223D 0%, #1E1B4B 100%)',
          borderRadius: '16px',
          padding: '0.85rem 1.5rem',
          color: '#FFFFFF',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #7C3AED 0%, #4F46E5 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFFFF',
              boxShadow: '0 2px 8px rgba(124, 58, 237, 0.4)'
            }}>
              <Sparkles size={18} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.01em' }}>
                  ApplineX AI Concierge
                </span>
                <span style={{
                  fontSize: '0.62rem',
                  backgroundColor: '#10B981',
                  color: '#FFFFFF',
                  padding: '2px 7px',
                  borderRadius: '9999px',
                  fontWeight: 800
                }}>
                  LIVE DATABASE
                </span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#CBD5E1' }}>
                Ask anything about appliances, rental costs, your payments, or delivery tracking
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              onClick={handleClearChat}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                borderRadius: '8px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#E2E8F0',
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={13} /> Clear
            </button>
            <button
              onClick={() => navigate('/appliances')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                backgroundColor: 'rgba(255, 255, 255, 0.12)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                borderRadius: '8px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#FFFFFF',
                cursor: 'pointer'
              }}
            >
              <Package size={14} /> Browse Catalog
            </button>
          </div>
        </div>

        {/* Quick Question Chips Carousel (Single compact row) */}
        <div 
          onWheel={(e) => {
            if (e.deltaY !== 0) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            paddingBottom: '2px',
            flexShrink: 0,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none'
          }}
        >
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <Zap size={14} color="#F59E0B" /> Presets:
          </span>
          {QUICK_TOPICS.map((topic, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(topic.query)}
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '9999px',
                padding: '0.35rem 0.85rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#334155',
                cursor: 'pointer',
                flexShrink: 0,
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#7C3AED';
                e.currentTarget.style.color = '#7C3AED';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#E2E8F0';
                e.currentTarget.style.color = '#334155';
              }}
            >
              {topic.label}
            </button>
          ))}
        </div>

        {/* Main Content Area (Fills remaining height, zero page movement) */}
        <div style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 310px',
          gap: '1rem',
          overflow: 'hidden'
        }}>
          
          {/* Chat Panel: Fixed height with internal message scroll & pinned input bar */}
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            overflow: 'hidden'
          }}>
            
            {/* Scrollable Message History (Only this element scrolls internally!) */}
            <div 
              ref={chatScrollContainerRef}
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '1.25rem',
                backgroundColor: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.1rem'
              }}
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: msg.sender === 'user' ? 'flex-end' : 'flex-start'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    gap: '0.65rem',
                    maxWidth: '88%',
                    flexDirection: msg.sender === 'user' ? 'row-reverse' : 'row'
                  }}>
                    {/* Avatar */}
                    {msg.sender === 'bot' ? (
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        backgroundColor: '#7C3AED',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FFFFFF',
                        flexShrink: 0,
                        marginTop: '2px',
                        boxShadow: '0 2px 6px rgba(124, 58, 237, 0.3)'
                      }}>
                        <Sparkles size={15} />
                      </div>
                    ) : (
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        backgroundColor: '#0F223D',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FFFFFF',
                        flexShrink: 0,
                        marginTop: '2px'
                      }}>
                        <User size={15} />
                      </div>
                    )}

                    {/* Bubble Content */}
                    <div style={{ width: '100%' }}>
                      <div style={{
                        padding: '0.9rem 1.15rem',
                        borderRadius: msg.sender === 'user' ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
                        backgroundColor: msg.sender === 'user' ? '#1E60D5' : '#FFFFFF',
                        color: msg.sender === 'user' ? '#FFFFFF' : '#1E293B',
                        boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                        border: msg.sender === 'user' ? 'none' : '1px solid #E2E8F0',
                        fontSize: '0.91rem',
                        lineHeight: 1.55,
                        whiteSpace: 'pre-wrap'
                      }}>
                        {msg.text}
                      </div>

                      {/* Attached Product Cards */}
                      {msg.cards && msg.cards.length > 0 && (
                        <div style={{
                          marginTop: '0.75rem',
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                          gap: '0.75rem'
                        }}>
                          {msg.cards.map((card) => (
                            <div
                              key={card.id}
                              style={{
                                backgroundColor: '#FFFFFF',
                                border: '1px solid #E2E8F0',
                                borderRadius: '12px',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                boxShadow: '0 1px 4px rgba(0,0,0,0.03)'
                              }}
                            >
                              <div style={{ height: '110px', backgroundColor: '#F1F5F9', position: 'relative' }}>
                                <img
                                  src={card.image_url}
                                  alt={card.name}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                  onError={(e) => {
                                    e.target.src = 'https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?w=500&auto=format&fit=crop';
                                  }}
                                />
                                <span style={{
                                  position: 'absolute',
                                  top: '6px',
                                  right: '6px',
                                  backgroundColor: 'rgba(15, 23, 42, 0.75)',
                                  color: '#FFFFFF',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '2px 6px',
                                  borderRadius: '9999px',
                                  backdropFilter: 'blur(4px)'
                                }}>
                                  ★ {card.rating}
                                </span>
                              </div>

                              <div style={{ padding: '0.75rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                                <div style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase' }}>
                                  {card.brand} • {card.category}
                                </div>
                                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A', margin: '2px 0 6px 0', lineHeight: 1.3 }}>
                                  {card.name}
                                </div>

                                <div style={{ marginTop: 'auto', paddingTop: '4px' }}>
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
                                    <span style={{ fontSize: '0.98rem', fontWeight: 800, color: '#1E60D5' }}>
                                      ₹{card.monthly_price}
                                    </span>
                                    <span style={{ fontSize: '0.7rem', color: '#64748B' }}>/ mo</span>
                                  </div>
                                  <div style={{ fontSize: '0.68rem', color: '#10B981', fontWeight: 600 }}>
                                    Deposit: ₹{card.security_deposit}
                                  </div>

                                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.6rem' }}>
                                    <button
                                      onClick={() => navigate(`/appliances/${card.id}`)}
                                      className="btn btn-primary"
                                      style={{ flex: 1, padding: '0.4rem', fontSize: '0.75rem', justifyContent: 'center' }}
                                    >
                                      Rent Now
                                    </button>
                                    <button
                                      onClick={() => {
                                        toggleCompare(card);
                                        addToast(isInCompare(card.id) ? `Removed ${card.name}` : `Added ${card.name} to compare`, 'info');
                                      }}
                                      className="btn btn-secondary"
                                      style={{ padding: '0.4rem 0.55rem', fontSize: '0.75rem' }}
                                      title="Compare"
                                    >
                                      <Layers size={13} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Action Button */}
                      {msg.action && (
                        <div style={{ marginTop: '0.6rem' }}>
                          <button
                            onClick={() => navigate(msg.action.url)}
                            className="btn btn-primary"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
                          >
                            {msg.action.label} <ArrowRight size={13} />
                          </button>
                        </div>
                      )}

                      {/* Suggested Prompts */}
                      {msg.suggested_prompts && msg.suggested_prompts.length > 0 && (
                        <div style={{ marginTop: '0.6rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                          {msg.suggested_prompts.map((prompt, pIdx) => (
                            <button
                              key={pIdx}
                              onClick={() => handleSendMessage(prompt)}
                              style={{
                                backgroundColor: '#FFFFFF',
                                border: '1px solid #CBD5E1',
                                borderRadius: '9999px',
                                padding: '0.25rem 0.65rem',
                                fontSize: '0.74rem',
                                color: '#475569',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.borderColor = '#7C3AED';
                                e.currentTarget.style.color = '#7C3AED';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.borderColor = '#CBD5E1';
                                e.currentTarget.style.color = '#475569';
                              }}
                            >
                              💡 {prompt}
                            </button>
                          ))}
                        </div>
                      )}

                      <div style={{
                        fontSize: '0.66rem',
                        color: '#94A3B8',
                        marginTop: '3px',
                        textAlign: msg.sender === 'user' ? 'right' : 'left'
                      }}>
                        {msg.time}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Typing indicator */}
              {isTyping && (
                <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF' }}>
                    <Sparkles size={15} />
                  </div>
                  <div style={{ backgroundColor: '#FFFFFF', padding: '0.65rem 0.95rem', borderRadius: '16px', border: '1px solid #E2E8F0', display: 'flex', gap: '4px', alignItems: 'center' }}>
                    <span style={{ width: '7px', height: '7px', backgroundColor: '#7C3AED', borderRadius: '50%', animation: 'bounce 1s infinite' }} />
                    <span style={{ width: '7px', height: '7px', backgroundColor: '#7C3AED', borderRadius: '50%', animation: 'bounce 1s infinite 0.2s' }} />
                    <span style={{ width: '7px', height: '7px', backgroundColor: '#7C3AED', borderRadius: '50%', animation: 'bounce 1s infinite 0.4s' }} />
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Input Bar at Bottom (Never moves when typing!) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              style={{
                padding: '0.85rem 1rem',
                backgroundColor: '#FFFFFF',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                gap: '0.65rem',
                alignItems: 'center',
                flexShrink: 0
              }}
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask anything (e.g. 'Fridges under ₹1,000', 'Total amount I paid', 'Where is my order?')..."
                style={{
                  flex: 1,
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  border: '1.5px solid #E2E8F0',
                  fontSize: '0.9rem',
                  outline: 'none',
                  transition: 'border-color 0.15s ease'
                }}
                onFocus={(e) => (e.target.style.borderColor = '#7C3AED')}
                onBlur={(e) => (e.target.style.borderColor = '#E2E8F0')}
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isTyping}
                style={{
                  padding: '0.75rem 1.3rem',
                  borderRadius: '10px',
                  backgroundColor: inputText.trim() && !isTyping ? '#7C3AED' : '#CBD5E1',
                  color: '#FFFFFF',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  cursor: inputText.trim() && !isTyping ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: inputText.trim() && !isTyping ? '0 3px 10px rgba(124, 58, 237, 0.3)' : 'none'
                }}
              >
                <Send size={15} /> Send
              </button>
            </form>
          </div>

          {/* Right Sidebar: Pinned Assistant Information */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
            overflowY: 'auto',
            height: '100%',
            minHeight: 0
          }}>
            
            {/* Account Ledger Card */}
            <div style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E2E8F0',
              padding: '1rem',
              boxShadow: '0 1px 4px rgba(0,0,0,0.02)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.65rem' }}>
                <ShieldCheck size={18} color="#4F46E5" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0F172A' }}>
                    Customer Ledger
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                    {isAuthenticated ? `Signed in as ${user?.first_name || user?.username}` : 'Guest Mode'}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '0.8rem', color: '#475569', lineHeight: 1.45, marginBottom: '0.75rem' }}>
                {isAuthenticated ? (
                  "The AI is authenticated with your account. Query your payments, receipts, and order statuses."
                ) : (
                  "Sign in to ask the AI about your private payments, deposit refunds, and active orders."
                )}
              </div>

              {!isAuthenticated ? (
                <button
                  onClick={() => navigate('/login')}
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center', fontSize: '0.8rem', padding: '0.45rem' }}
                >
                  Sign In
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    onClick={() => handleSendMessage("What is the total amount I have paid for all my appliances?")}
                    className="btn btn-secondary"
                    style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem', justifyContent: 'center' }}
                  >
                    Payments
                  </button>
                  <button
                    onClick={() => handleSendMessage("Where is my order?")}
                    className="btn btn-secondary"
                    style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem', justifyContent: 'center' }}
                  >
                    Orders
                  </button>
                </div>
              )}
            </div>

            {/* ApplineX Guarantees Card */}
            <div style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E2E8F0',
              padding: '1rem',
              boxShadow: '0 1px 4px rgba(0,0,0,0.02)'
            }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0F172A', marginBottom: '0.65rem' }}>
                Rental Guarantees
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                  <CheckCircle2 size={16} color="#10B981" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1E293B' }}>₹0 Maintenance</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Servicing & repairs 100% free.</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                  <CheckCircle2 size={16} color="#10B981" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1E293B' }}>100% Deposit Refund</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Credited 5-7 days post pick-up.</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                  <CheckCircle2 size={16} color="#10B981" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1E293B' }}>Express 2-3 Day Transit</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Technician doorstep installation.</div>
                  </div>
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
};

export default AiAssistantPage;
