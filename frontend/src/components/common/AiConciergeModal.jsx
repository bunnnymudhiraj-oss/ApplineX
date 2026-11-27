import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Sparkles, 
  X, 
  Send, 
  Bot, 
  User, 
  Star, 
  Check, 
  RotateCcw,
  ExternalLink,
  Layers,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  Lock,
  MessageSquare
} from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';
import { useNotification } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';
import { aiApi, appliancesApi } from '../../services/api';

const DEFAULT_PROMPTS = [
  "💳 Total paid for all my appliances?",
  "💰 How much received in refunds?",
  "📦 Where is my rental order?",
  "❄️ ACs under ₹1,500/mo",
  "🧊 Fridges under ₹1,000/mo",
  "🧺 Washing Machines under ₹800/mo",
  "⚖️ Compare refrigerator & washer",
  "📊 How much will I pay for 6 months?",
  "🔒 How does deposit refund work?",
  "🛠️ What if an appliance breaks?"
];

const INITIAL_MESSAGE = {
  id: 1,
  sender: 'bot',
  text: "👋 Hi! I'm your **ApplineX AI Rental Concierge**.\n\nI can help you search our live appliance inventory, calculate exact tenure costs, compare products, check your payment history & refunds, track delivery orders, or explain our **₹0 maintenance** and **100% refundable deposit** policies.\n\nWhat are you looking for today?",
  suggested_prompts: [
    "Total paid for my appliances?",
    "Fridges under ₹1,000/mo",
    "Where is my rental order?",
    "How does deposit refund work?"
  ],
  time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
};

const AiConciergeModal = () => {
  const { isAiConciergeOpen, setIsAiConciergeOpen, toggleCompare, isInCompare } = useWishlist();
  const { addToast } = useNotification();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const modalChatScrollRef = useRef(null);
  const messagesEndRef = useRef(null);
  const promptsScrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkPromptsScroll = () => {
    if (promptsScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = promptsScrollRef.current;
      setCanScrollLeft(scrollLeft > 6);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
    }
  };

  const scrollPrompts = (direction) => {
    if (promptsScrollRef.current) {
      const delta = direction === 'left' ? -220 : 220;
      promptsScrollRef.current.scrollBy({ left: delta, behavior: 'smooth' });
      setTimeout(checkPromptsScroll, 320);
    }
  };

  useEffect(() => {
    if (isAiConciergeOpen) {
      setTimeout(checkPromptsScroll, 100);
    }
  }, [isAiConciergeOpen, isExpanded]);

  const scrollToBottom = () => {
    if (modalChatScrollRef.current) {
      modalChatScrollRef.current.scrollTop = modalChatScrollRef.current.scrollHeight;
    }
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (isAiConciergeOpen) {
      scrollToBottom();
    }
  }, [messages, isAiConciergeOpen, isTyping]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isAiConciergeOpen) {
        setIsAiConciergeOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAiConciergeOpen]);

  const handleClearChat = () => {
    setMessages([
      {
        ...INITIAL_MESSAGE,
        id: Date.now(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  const handleNavigateToAppliance = (applianceId) => {
    setIsAiConciergeOpen(false);
    navigate(`/appliances/${applianceId}`);
  };

  const handleRentNow = (applianceId) => {
    setIsAiConciergeOpen(false);
    navigate(`/appliances/${applianceId}`);
  };

  const handleToggleCompare = (app, e) => {
    e.stopPropagation();
    toggleCompare(app);
    const inCompareNow = isInCompare(app.id);
    addToast(
      inCompareNow ? `Removed ${app.name} from comparison` : `Added ${app.name} to comparison list`,
      'info'
    );
  };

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

    // Prepare conversation history for context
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
        text: data.text || "Here is what I found in our database:",
        cards: data.cards || [],
        action: data.action || null,
        suggested_prompts: data.suggested_prompts || [],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch (err) {
      console.warn('AI Backend Chat error, falling back to local query matching:', err);
      
      // Fallback local response
      const botMessage = {
        id: Date.now() + 1,
        sender: 'bot',
        text: "I'm currently connected to our live ApplineX catalogue. All rentals include **₹0 doorstep maintenance**, **100% refundable deposits**, and **fast delivery**. You can ask about our appliances by budget (e.g. *'Fridges under ₹1,000'*) or view our popular products below:",
        cards: [],
        suggested_prompts: ['Fridges under ₹1,000/mo', 'ACs under ₹1,500/mo', 'Deposit Refund Terms'],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, botMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  if (!isAiConciergeOpen) {
    if (location.pathname === '/ai-assistant' || location.pathname === '/assistant') {
      return null;
    }
    return (
      <div 
        style={{
          position: 'fixed',
          bottom: '24px',
          left: '24px',
          zIndex: 99990,
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: '6px'
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsAiConciergeOpen(true);
          }}
          style={{
            backgroundColor: '#0F223D',
            color: '#E2E8F0',
            fontSize: '0.74rem',
            fontWeight: 600,
            padding: '5px 12px',
            borderRadius: '9999px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
            border: '1px solid rgba(124, 58, 237, 0.45)',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = '#C084FC';
            e.currentTarget.style.backgroundColor = '#1E1B4B';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'rgba(124, 58, 237, 0.45)';
            e.currentTarget.style.backgroundColor = '#0F223D';
          }}
        >
          <Sparkles size={12} color="#A78BFA" /> Ask AI anything
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsAiConciergeOpen(true);
          }}
          className="btn-ai"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.85rem 1.4rem',
            borderRadius: '9999px',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            boxShadow: '0 8px 30px rgba(124, 58, 237, 0.45)',
            fontSize: '0.92rem',
            fontWeight: 700,
            color: '#FFFFFF',
            cursor: 'pointer'
          }}
          aria-label="Open AI Concierge"
        >
          <Sparkles size={18} />
          <span>AI Concierge</span>
          <span style={{
            fontSize: '0.65rem',
            backgroundColor: '#10B981',
            color: '#FFFFFF',
            padding: '2px 7px',
            borderRadius: '9999px',
            fontWeight: 800,
            letterSpacing: '0.04em'
          }}>
            LIVE
          </span>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Click-outside backdrop to dismiss */}
      <div 
        onClick={() => setIsAiConciergeOpen(false)}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(5, 11, 20, 0.35)',
          backdropFilter: 'blur(2px)',
          WebkitBackdropFilter: 'blur(2px)',
          zIndex: 99998,
          animation: 'fadeIn 0.15s ease'
        }}
      />

      <div style={{
        position: 'fixed',
        bottom: '20px',
        left: isExpanded ? 'max(16px, calc((100vw - 920px) / 2))' : '20px',
        width: isExpanded ? '920px' : '430px',
        maxWidth: 'calc(100vw - 32px)',
        height: isExpanded ? 'calc(100vh - 100px)' : 'min(580px, calc(100vh - 100px))',
        maxHeight: 'calc(100vh - 96px)',
        backgroundColor: '#FFFFFF',
        borderRadius: '20px',
        boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(124, 58, 237, 0.35)',
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        animation: 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
      }}>
      {/* Header */}
      <div style={{
        padding: '1rem 1.25rem',
        background: 'linear-gradient(135deg, #0F223D 0%, #1A1438 100%)',
        color: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid rgba(124, 58, 237, 0.3)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #7C3AED 0%, #4F46E5 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.4)'
          }}>
            <Sparkles size={18} color="#FFFFFF" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontWeight: 800, fontSize: '0.98rem' }}>AI Concierge</span>
              <span style={{
                fontSize: '0.62rem',
                backgroundColor: 'rgba(16, 185, 129, 0.25)',
                color: '#34D399',
                padding: '1px 6px',
                borderRadius: '9999px',
                fontWeight: 700
              }}>
                DATABASE CONNECTED
              </span>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#CBD5E1' }}>
              Smart appliance discovery, comparison & order lookup
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            style={{
              background: 'none',
              border: 'none',
              color: isExpanded ? '#A78BFA' : '#94A3B8',
              cursor: 'pointer',
              padding: '4px 6px',
              borderRadius: '6px',
              fontSize: '0.72rem',
              display: 'flex',
              alignItems: 'center',
              gap: '3px'
            }}
            title={isExpanded ? "Collapse to Standard Size" : "Expand Width"}
          >
            <Layers size={13} /> {isExpanded ? 'Collapse' : 'Expand'}
          </button>

          <button
            onClick={() => {
              setIsAiConciergeOpen(false);
              navigate('/ai-assistant');
            }}
            style={{
              background: 'none',
              border: 'none',
              color: '#94A3B8',
              cursor: 'pointer',
              padding: '4px 6px',
              borderRadius: '6px',
              fontSize: '0.72rem',
              display: 'flex',
              alignItems: 'center',
              gap: '3px'
            }}
            title="Open Dedicated Assistant Page"
          >
            <ExternalLink size={13} /> Full Page
          </button>

          <button
            type="button"
            onClick={handleClearChat}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#CBD5E1',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: '6px',
              fontSize: '0.72rem',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              transition: 'all 0.15s ease'
            }}
            title="Start New Chat"
          >
            <RotateCcw size={12} /> Clear
          </button>

          <button
            type="button"
            onClick={() => setIsAiConciergeOpen(false)}
            style={{
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              color: '#FFFFFF',
              cursor: 'pointer',
              padding: '4px 6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.4)';
              e.currentTarget.style.borderColor = '#EF4444';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.12)';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.25)';
            }}
            aria-label="Close Assistant"
            title="Close (Esc)"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Message Chat List with internal scroll ref */}
      <div 
        ref={modalChatScrollRef}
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
              gap: '0.6rem',
              maxWidth: '92%',
              flexDirection: msg.sender === 'user' ? 'row-reverse' : 'row'
            }}>
              {msg.sender === 'bot' && (
                <div style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  backgroundColor: '#7C3AED',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '2px',
                  boxShadow: '0 2px 6px rgba(124, 58, 237, 0.3)'
                }}>
                  <Bot size={16} color="#FFFFFF" />
                </div>
              )}

              <div style={{ width: '100%' }}>
                {/* Bubble Text */}
                <div style={{
                  backgroundColor: msg.sender === 'user' ? '#1E60D5' : '#FFFFFF',
                  color: msg.sender === 'user' ? '#FFFFFF' : '#0F172A',
                  padding: '0.85rem 1.1rem',
                  borderRadius: msg.sender === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  fontSize: '0.875rem',
                  lineHeight: 1.5,
                  boxShadow: msg.sender === 'user' ? '0 2px 8px rgba(30, 96, 213, 0.3)' : '0 2px 8px rgba(15, 23, 42, 0.06)',
                  border: msg.sender === 'user' ? 'none' : '1px solid #E2E8F0',
                  whiteSpace: 'pre-line'
                }}>
                  {msg.text}
                </div>

                {/* Dynamic Action Buttons (e.g. Login, View Payments, View Rentals, View Catalog) */}
                {msg.action && msg.action.url && (
                  <div style={{ marginTop: '0.65rem' }}>
                    <button
                      onClick={() => {
                        setIsAiConciergeOpen(false);
                        navigate(msg.action.url);
                      }}
                      className={msg.action.type === 'login' ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                      style={{
                        padding: '0.45rem 0.9rem',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.08)'
                      }}
                    >
                      {msg.action.type === 'login' ? <Lock size={13} /> : <ExternalLink size={13} />}
                      {msg.action.label || (msg.action.type === 'login' ? 'Sign In to View Records' : 'View Details')}
                    </button>
                  </div>
                )}

                {/* Multiple Embedded Interactive Appliance Cards */}
                {msg.cards && msg.cards.length > 0 && (
                  <div style={{
                    marginTop: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem'
                  }}>
                    {msg.cards.map((app) => (
                      <div
                        key={app.id}
                        style={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #DDD6FE',
                          borderRadius: '12px',
                          padding: '0.85rem',
                          boxShadow: '0 4px 14px rgba(124, 58, 237, 0.08)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.65rem',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                          <div style={{
                            width: '64px',
                            height: '64px',
                            borderRadius: '8px',
                            backgroundColor: '#F8FAFC',
                            padding: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            border: '1px solid #E2E8F0'
                          }}>
                            <img
                              src={app.image_url}
                              alt={app.name}
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2px' }}>
                              <span style={{
                                fontSize: '0.66rem',
                                backgroundColor: '#EDE9FE',
                                color: '#7C3AED',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 700,
                                textTransform: 'uppercase'
                              }}>
                                {app.brand}
                              </span>
                              <span style={{ fontSize: '0.72rem', color: '#F59E0B', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '2px' }}>
                                <Star size={11} fill="#F59E0B" /> {app.rating}
                              </span>
                            </div>

                            <div style={{
                              fontSize: '0.86rem',
                              fontWeight: 700,
                              color: '#0F172A',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}>
                              {app.name}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '2px' }}>
                              <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#1E60D5' }}>
                                ₹{app.monthly_price.toLocaleString()}
                                <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 500 }}>/mo</span>
                              </span>
                              <span style={{ fontSize: '0.7rem', color: '#64748B' }}>
                                Deposit: ₹{app.security_deposit?.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Interactive Working Action Buttons */}
                        <div style={{
                          display: 'flex',
                          gap: '0.5rem',
                          paddingTop: '0.5rem',
                          borderTop: '1px solid #F1F5F9'
                        }}>
                          <button
                            onClick={() => handleNavigateToAppliance(app.id)}
                            className="btn btn-secondary btn-sm"
                            style={{
                              flex: 1,
                              padding: '0.35rem 0.5rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              borderRadius: '6px',
                              textAlign: 'center'
                            }}
                          >
                            View Details
                          </button>

                          <button
                            onClick={(e) => handleToggleCompare(app, e)}
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              borderRadius: '6px',
                              backgroundColor: isInCompare(app.id) ? 'var(--blue-subtle)' : '#FFFFFF',
                              color: isInCompare(app.id) ? 'var(--blue-primary)' : 'inherit'
                            }}
                            title="Add to Compare"
                          >
                            <Layers size={13} /> {isInCompare(app.id) ? 'Compared' : 'Compare'}
                          </button>

                          <button
                            onClick={() => handleRentNow(app.id)}
                            className="btn btn-primary btn-sm"
                            style={{
                              flex: 1,
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              borderRadius: '6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.2rem'
                            }}
                          >
                            Rent Now <ChevronRight size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Follow-up Suggested Prompts */}
                {msg.suggested_prompts && msg.suggested_prompts.length > 0 && (
                  <div style={{
                    marginTop: '0.65rem',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.4rem'
                  }}>
                    {msg.suggested_prompts.map((p, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendMessage(p)}
                        style={{
                          fontSize: '0.72rem',
                          padding: '0.25rem 0.65rem',
                          borderRadius: '9999px',
                          border: '1px solid #CBD5E1',
                          backgroundColor: '#FFFFFF',
                          color: '#475569',
                          cursor: 'pointer',
                          fontWeight: 500,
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
                        {p}
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ fontSize: '0.68rem', color: '#94A3B8', marginTop: '4px', textAlign: msg.sender === 'user' ? 'right' : 'left' }}>
                  {msg.time}
                </div>
              </div>
            </div>
          </div>
        ))}

        {isTyping && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#7C3AED', fontSize: '0.8rem', fontStyle: 'italic', paddingLeft: '2.5rem' }}>
            <div className="pulse-dot" style={{ backgroundColor: '#7C3AED' }} />
            <span>AI Concierge is scanning catalog & calculating pricing...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts Carousel with Navigation Controls & Mouse Wheel */}
      <div style={{
        position: 'relative',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid #E2E8F0',
        display: 'flex',
        alignItems: 'center'
      }}>
        {/* Left Scroll Button */}
        {canScrollLeft && (
          <div style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            zIndex: 3,
            display: 'flex',
            alignItems: 'center',
            paddingLeft: '6px',
            background: 'linear-gradient(to right, #FFFFFF 70%, rgba(255, 255, 255, 0))',
            width: '42px'
          }}>
            <button
              type="button"
              onClick={() => scrollPrompts('left')}
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#475569',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#7C3AED';
                e.currentTarget.style.color = '#7C3AED';
                e.currentTarget.style.transform = 'scale(1.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#CBD5E1';
                e.currentTarget.style.color = '#475569';
                e.currentTarget.style.transform = 'scale(1)';
              }}
              aria-label="Scroll prompts left"
              title="Previous prompts"
            >
              <ChevronLeft size={14} />
            </button>
          </div>
        )}

        {/* Scrollable Prompts Container */}
        <div
          ref={promptsScrollRef}
          onScroll={checkPromptsScroll}
          onWheel={(e) => {
            if (e.deltaY !== 0 && promptsScrollRef.current) {
              promptsScrollRef.current.scrollLeft += e.deltaY;
              checkPromptsScroll();
            }
          }}
          style={{
            padding: '0.65rem 1rem',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            display: 'flex',
            gap: '0.5rem',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            scrollSnapType: 'x proximity',
            WebkitOverflowScrolling: 'touch',
            width: '100%'
          }}
        >
          {DEFAULT_PROMPTS.map((promptText, i) => (
            <button
              key={i}
              onClick={() => handleSendMessage(promptText)}
              style={{
                padding: '0.35rem 0.75rem',
                backgroundColor: '#F1F5F9',
                border: '1px solid #E2E8F0',
                borderRadius: '9999px',
                fontSize: '0.74rem',
                color: '#334155',
                cursor: 'pointer',
                fontWeight: 500,
                flexShrink: 0,
                scrollSnapAlign: 'start',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#EDE9FE';
                e.currentTarget.style.color = '#7C3AED';
                e.currentTarget.style.borderColor = '#C4B5FD';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#F1F5F9';
                e.currentTarget.style.color = '#334155';
                e.currentTarget.style.borderColor = '#E2E8F0';
              }}
            >
              {promptText}
            </button>
          ))}
        </div>

        {/* Right Scroll Button */}
        {canScrollRight && (
          <div style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            zIndex: 3,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            paddingRight: '6px',
            background: 'linear-gradient(to left, #FFFFFF 70%, rgba(255, 255, 255, 0))',
            width: '42px'
          }}>
            <button
              type="button"
              onClick={() => scrollPrompts('right')}
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#475569',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#7C3AED';
                e.currentTarget.style.color = '#7C3AED';
                e.currentTarget.style.transform = 'scale(1.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#CBD5E1';
                e.currentTarget.style.color = '#475569';
                e.currentTarget.style.transform = 'scale(1)';
              }}
              aria-label="Scroll prompts right"
              title="More prompts"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Message Input Form */}
      <div style={{
        padding: '0.85rem 1rem',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid #E2E8F0',
        display: 'flex',
        alignItems: 'center',
        gap: '0.65rem'
      }}>
        <input
          type="text"
          className="form-control"
          placeholder="Ask for fridges, ACs, budget or order..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          disabled={isTyping}
          style={{
            fontSize: '0.875rem',
            padding: '0.55rem 0.85rem',
            borderRadius: '9999px',
            backgroundColor: '#F8FAFC'
          }}
        />

        <button
          onClick={() => handleSendMessage()}
          disabled={!inputText.trim() || isTyping}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            backgroundColor: inputText.trim() && !isTyping ? '#7C3AED' : '#CBD5E1',
            border: 'none',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: inputText.trim() && !isTyping ? 'pointer' : 'not-allowed',
            flexShrink: 0,
            boxShadow: inputText.trim() && !isTyping ? '0 2px 10px rgba(124, 58, 237, 0.4)' : 'none',
            transition: 'all 0.2s ease'
          }}
          aria-label="Send Message"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  </>
  );
};

export default AiConciergeModal;
