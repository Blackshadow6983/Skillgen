import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  MessageSquare,
  Hash,
  Send,
  Code2,
  ThumbsUp,
  CheckCircle2,
  PlusCircle,
  HelpCircle,
  UserCheck,
  ShieldCheck
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { Skeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { Community, ChatMessage, ForumPost, MentorProfile, CommunityChannel } from '../types';

export const CommunitiesView: React.FC = () => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { success, warning } = useToast();

  const [communities, setCommunities] = useState<Community[]>([]);
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<CommunityChannel | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [forumPosts, setForumPosts] = useState<ForumPost[]>([]);
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [activeTab, setActiveTab] = useState<'chat' | 'forum' | 'mentors'>('chat');

  // Chat inputs
  const [messageText, setMessageText] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Forum modal
  const [showNewPostModal, setShowNewPostModal] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostCategory] = useState('Question');

  // Mentorship request modal
  const [selectedMentor, setSelectedMentor] = useState<MentorProfile | null>(null);
  const [mentorTopic, setMentorTopic] = useState('');
  const [mentorMessage, setMentorMessage] = useState('');
  const [isSubmittingMentorReq, setIsSubmittingMentorReq] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // 1. Initial Load of Communities & Mentors
  useEffect(() => {
    const fetchInitial = async () => {
      try {
        const [comms, mentorList] = await Promise.all([
          api.listCommunities(),
          api.listMentors(),
        ]);
        setCommunities(comms);
        setMentors(mentorList);
        if (comms.length > 0) {
          setSelectedCommunity(comms[0]);
          if (comms[0].channels && comms[0].channels.length > 0) {
            setSelectedChannel(comms[0].channels[0]);
          }
        }
      } catch (err) {
        console.error('Failed to load communities', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchInitial();
  }, [isAuthenticated]);

  // 2. Fetch Channel Messages + Subscribe to Live SSE Stream when Channel Changes
  useEffect(() => {
    if (!selectedChannel) return;
    let isCancelled = false;

    const fetchMsgs = async () => {
      try {
        const msgs = await api.getChannelMessages(selectedChannel.id);
        if (isCancelled) return;
        setMessages(msgs);
        scrollToBottom();
      } catch (err) {
        console.error('Failed to load messages', err);
      }
    };
    fetchMsgs();

    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource(`/api/v1/communities/channels/${selectedChannel.id}/stream`);
      es.addEventListener('message', (event: MessageEvent) => {
        try {
          const incoming = JSON.parse(event.data) as ChatMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
          scrollToBottom();
        } catch {
          // ignore malformed SSE event
        }
      });
    }

    return () => {
      isCancelled = true;
      es?.close();
    };
  }, [selectedChannel]);

  // 3. Fetch Forum Posts when Community Changes
  useEffect(() => {
    if (!selectedCommunity) return;
    const fetchPosts = async () => {
      try {
        const posts = await api.listForumPosts(selectedCommunity.id);
        setForumPosts(posts);
      } catch (err) {
        console.error('Failed to load forum posts', err);
      }
    };
    fetchPosts();
  }, [selectedCommunity]);

  const handleToggleJoin = async (commId: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await api.toggleJoinCommunity(commId);
      setCommunities((prev) =>
        prev.map((c) =>
          c.id === commId ? { ...c, is_member: res.joined, member_count: res.member_count } : c
        )
      );
      if (selectedCommunity?.id === commId) {
        setSelectedCommunity((prev) =>
          prev ? { ...prev, is_member: res.joined, member_count: res.member_count } : null
        );
      }
      success(
        res.joined ? 'Joined Community!' : 'Left Community',
        res.joined ? '+5 Reputation Points' : 'You have left this community.'
      );
    } catch (err: any) {
      warning('Join failed', err.message);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    if (!messageText.trim() && !codeSnippet.trim()) {
      warning('Empty Message', 'Please enter a message.');
      return;
    }
    if (!selectedChannel) return;

    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }

    if (selectedCommunity && !selectedCommunity.is_member) {
      warning('Join Community', 'You must join this community before sending messages.');
      return;
    }

    setIsSending(true);
    try {
      const newMsg = await api.sendMessage(selectedChannel.id, {
        message_text: messageText.trim(),
        code_snippet: codeSnippet.trim() || undefined,
        code_language: codeSnippet.trim() ? 'typescript' : undefined,
      });
      setMessages((prev) => [...prev, newMsg]);
      setMessageText('');
      setCodeSnippet('');
      setShowCodeInput(false);
      success('Message Sent', 'Message sent successfully.');
      scrollToBottom();
    } catch (err: any) {
      const msg = typeof err?.message === 'string' && err.message !== '[object Object]'
        ? err.message
        : 'Unable to send message. Please try again.';
      warning('Send Error', msg);
    } finally {
      setIsSending(false);
    }
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await api.reactToMessage(messageId, emoji);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m))
      );
    } catch (err: any) {
      warning('Reaction failed', err.message);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCommunity || !newPostTitle.trim() || !newPostContent.trim()) return;
    try {
      const post = await api.createForumPost({
        community_id: selectedCommunity.id,
        title: newPostTitle,
        content: newPostContent,
        category: newPostCategory,
      });
      setForumPosts((prev) => [post, ...prev]);
      setShowNewPostModal(false);
      setNewPostTitle('');
      setNewPostContent('');
      success('Question Posted', '+5 Reputation Points earned!');
    } catch (err: any) {
      warning('Post Failed', err.message);
    }
  };

  const handleUpvotePost = async (postId: string) => {
    try {
      const res = await api.upvotePost(postId);
      setForumPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, upvotes: res.upvotes } : p))
      );
    } catch (err: any) {
      warning('Upvote Failed', err.message);
    }
  };

  const handleRequestMentorship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMentor) return;
    setIsSubmittingMentorReq(true);
    try {
      await api.requestMentorship(selectedMentor.id, mentorTopic, mentorMessage);
      setSelectedMentor(null);
      setMentorTopic('');
      setMentorMessage('');
      success('Guidance Request Sent!', 'The mentor has been notified and will reach out.');
    } catch (err: any) {
      warning('Request Error', err.message);
    } finally {
      setIsSubmittingMentorReq(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
        <Skeleton variant="rectangular" height={100} />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Skeleton variant="rectangular" height={400} />
          <Skeleton variant="rectangular" height={400} className="md:col-span-3" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-dark-border pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#686761] text-xs font-semibold mb-2">
            <Users className="w-3.5 h-3.5 text-[#252525]" />
            <span>Student & Mentor Community</span>
          </div>
          <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Peer Communities & Mentorship
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
            Connect with experienced seniors, participate in real-time channel chats, post technical questions to community forums, and book 1-on-1 guidance sessions.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 bg-[#FFFFFF] border border-[#E2E0D9] p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'chat'
                ? 'bg-[#252525] text-[#FFFFFF] shadow-subtle'
                : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Channels & Chat
          </button>
          <button
            onClick={() => setActiveTab('forum')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'forum'
                ? 'bg-[#252525] text-[#FFFFFF] shadow-subtle'
                : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Discussion Forum
          </button>
          <button
            onClick={() => setActiveTab('mentors')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'mentors'
                ? 'bg-[#252525] text-[#FFFFFF] shadow-subtle'
                : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            Find Mentors ({mentors.length})
          </button>
        </div>
      </div>

      {/* Main Split Layout: Communities List + Selected Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Community Selector & Channel Tree (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="p-4">
            <h3 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3">
              Explore Communities ({communities.length})
            </h3>
            <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto pr-1">
              {communities.map((comm) => {
                const isSelected = selectedCommunity?.id === comm.id;
                return (
                  <div
                    key={comm.id}
                    onClick={() => {
                      setSelectedCommunity(comm);
                      if (comm.channels?.length) setSelectedChannel(comm.channels[0]);
                    }}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                      isSelected
                        ? 'bg-[#FAF9F6] border-[#252525] shadow-subtle'
                        : 'bg-[#FFFFFF] border-[#E2E0D9] hover:bg-[#EAE8E1]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={comm.logo_url || 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=150'}
                        alt={comm.name}
                        className="w-8 h-8 rounded-lg object-cover"
                      />
                      <div>
                        <div className="text-xs font-bold text-[var(--text-primary)]">{comm.name}</div>
                        <div className="text-[10px] text-[var(--text-secondary)]">
                          {comm.member_count} members • {comm.category}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleJoin(comm.id);
                      }}
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition-all ${
                        comm.is_member
                          ? 'bg-[#EEECE6] text-[#686761] border border-[#E2E0D9] hover:bg-[#EAE8E1] hover:text-[#252525]'
                          : 'bg-[#252525] hover:bg-[#3A3936] text-[#FFFFFF]'
                      }`}
                    >
                      {comm.is_member ? 'Joined' : 'Join'}
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Channels List for Selected Community */}
          {selectedCommunity && activeTab === 'chat' && (
            <Card className="p-4">
              <div className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3 flex items-center justify-between">
                <span>{selectedCommunity.name} Channels</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {selectedCommunity.channels?.map((channel) => {
                  const isChanSelected = selectedChannel?.id === channel.id;
                  return (
                    <button
                      key={channel.id}
                      onClick={() => setSelectedChannel(channel)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 ${
                        isChanSelected
                          ? 'bg-[#252525] border border-[#252525] text-[#FFFFFF] font-bold'
                          : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] border border-transparent'
                      }`}
                    >
                      <Hash className={`w-3.5 h-3.5 ${isChanSelected ? 'text-[#FFFFFF]' : 'text-[#92918A]'}`} />
                      <span>{channel.name}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        {/* Right Column: Chat Feed, Forum, or Mentors (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* TAB 1: REAL-TIME CHANNEL CHAT */}
          {activeTab === 'chat' && selectedChannel && (
            <Card className="p-0 overflow-hidden flex flex-col h-[650px]">
              {/* Channel Header */}
              <div className="p-4 bg-[#EEECE6] border-b border-[#E2E0D9] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Hash className="w-5 h-5 text-[#252525]" />
                  <div>
                    <h3 className="text-sm font-bold text-[#252525] leading-tight">
                      {selectedChannel.name}
                    </h3>
                    <span className="text-[11px] text-[#686761]">
                      {selectedChannel.description || 'Community discussion channel'}
                    </span>
                  </div>
                </div>
                <Badge variant="outline">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live Channel
                  </span>
                </Badge>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
                {messages.length > 0 ? (
                  messages.map((msg) => (
                    <div key={msg.id} className="flex items-start gap-3 text-xs group">
                      <img
                        src={msg.user_avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=peer'}
                        alt={msg.user_name}
                        className="w-8 h-8 rounded-lg object-cover bg-dark-surface shrink-0"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-bold text-[var(--text-primary)]">{msg.user_name}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#EEECE6] text-[#686761] font-semibold border border-[#E2E0D9]">
                            {msg.user_reputation_level}
                          </span>
                          <span className="text-[10px] text-[#92918A]">
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <p className="text-[#252525] leading-relaxed bg-[#FAF9F6] p-2.5 rounded-xl border border-[#E2E0D9] inline-block max-w-xl">
                          {msg.message_text}
                        </p>

                        {/* Code Snippet Box */}
                        {msg.code_snippet && (
                          <div className="mt-2 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] p-3 max-w-xl font-mono text-[11px] text-[#252525] overflow-x-auto">
                            <div className="text-[9px] uppercase tracking-wider text-[#92918A] mb-1">Code Snippet</div>
                            <pre><code>{msg.code_snippet}</code></pre>
                          </div>
                        )}

                        {/* Reactions Bar */}
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <button
                            onClick={() => handleReaction(msg.id, '👍')}
                            className="px-2 py-0.5 rounded-full bg-dark-surface border border-dark-border hover:border-slate-600 text-[11px] text-[var(--text-secondary)] flex items-center gap-1"
                          >
                            <span>👍</span>
                            <span>{msg.reactions?.['👍']?.length || 0}</span>
                          </button>
                          <button
                            onClick={() => handleReaction(msg.id, '❤️')}
                            className="px-2 py-0.5 rounded-full bg-dark-surface border border-dark-border hover:border-slate-600 text-[11px] text-[var(--text-secondary)] flex items-center gap-1"
                          >
                            <span>❤️</span>
                            <span>{msg.reactions?.['❤️']?.length || 0}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-16 text-[var(--text-muted)] text-xs">
                    No messages in #{selectedChannel.name} yet. Be the first to start the conversation!
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input Box */}
              <form onSubmit={handleSendMessage} className="p-3 bg-[#EEECE6] border-t border-[#E2E0D9] flex flex-col gap-2">
                {showCodeInput && (
                  <textarea
                    placeholder="Paste code snippet here..."
                    rows={3}
                    value={codeSnippet}
                    onChange={(e) => setCodeSnippet(e.target.value)}
                    className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-2.5 text-xs font-mono text-[#252525] outline-none focus:border-[#252525]"
                  />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCodeInput(!showCodeInput)}
                    className={`p-2 rounded-xl border transition-all ${
                      showCodeInput ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]' : 'bg-[#FAF9F6] text-[#686761] border-[#E2E0D9] hover:bg-[#EAE8E1] hover:text-[#252525]'
                    }`}
                    title="Insert Code Snippet"
                  >
                    <Code2 className="w-4 h-4" />
                  </button>

                  <input
                    type="text"
                    placeholder={`Message #${selectedChannel.name}...`}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    className="flex-1 bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-4 py-2.5 text-xs text-[#252525] placeholder:text-[#92918A] outline-none focus:border-[#252525]/60"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isSending}
                    disabled={!messageText.trim() && !codeSnippet.trim()}
                    icon={<Send className="w-3.5 h-3.5" />}
                  >
                    Send
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* TAB 2: DISCUSSION FORUM */}
          {activeTab === 'forum' && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">Technical Questions & Guides</h3>
                  <span className="text-xs text-[var(--text-secondary)]">Important answers persist and earn up to +25 reputation</span>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!isAuthenticated) openAuthModal('signin');
                    else setShowNewPostModal(true);
                  }}
                  icon={<PlusCircle className="w-4 h-4" />}
                >
                  Ask Question
                </Button>
              </div>

              {forumPosts.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {forumPosts.map((post) => (
                    <Card key={post.id} hover className="p-5 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#EEECE6] border border-[#E2E0D9] text-[#686761]">
                              {post.category}
                            </span>
                            {post.is_solved && (
                              <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#252525] text-[#FFFFFF] flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Solved
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-[var(--text-primary)] mb-1.5">{post.title}</h4>
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">{post.content}</p>
                        </div>

                        {/* Upvote Button */}
                        <button
                          type="button"
                          onClick={() => handleUpvotePost(post.id)}
                          className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-dark-surface border border-dark-border hover:border-brand-500 text-[var(--text-secondary)] hover:text-[#252525] transition-all shrink-0"
                        >
                          <ThumbsUp className="w-4 h-4" />
                          <span className="text-xs font-bold mt-1">{post.upvotes}</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-3 border-t border-dark-border">
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--text-secondary)] font-semibold">{post.user_name}</span>
                          <span className="text-[10px] text-[var(--text-muted)]">• {post.user_reputation_level}</span>
                        </div>
                        <span className="text-[#252525] font-medium">{post.comment_count} Answers</span>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="text-center py-16">
                  <HelpCircle className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                  <div className="text-sm font-semibold text-[var(--text-primary)]">No Questions in this Community Yet</div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm mx-auto">
                    Have a technical doubt or need guidance? Ask the community and get verified answers.
                  </p>
                </Card>
              )}
            </div>
          )}

          {/* TAB 3: MENTORSHIP FINDER */}
          {activeTab === 'mentors' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mentors.map((mentor) => (
                <Card key={mentor.id} hover className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={mentor.avatar_url || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'}
                          alt={mentor.full_name}
                          className="w-12 h-12 rounded-xl object-cover bg-dark-surface"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-sm text-[var(--text-primary)]">{mentor.full_name}</span>
                            {mentor.is_verified && (
                              <span title="Verified Mentor">
                                <ShieldCheck className="w-4 h-4 text-[#252525]" />
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--text-secondary)]">{mentor.experience_years}y Experience</span>
                        </div>
                      </div>
                      <Badge variant="amber">★ {mentor.rating}</Badge>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] font-medium mb-3">{mentor.headline}</p>

                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {mentor.expertise.map((exp, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-2 py-0.5 rounded bg-dark-surface border border-dark-border text-[#252525]"
                        >
                          {exp}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-dark-border">
                    <span className="text-xs text-[var(--text-secondary)]">
                      Slots Available: <strong className="text-[#252525]">{mentor.available_slots}</strong>
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        if (!isAuthenticated) openAuthModal('signin');
                        else setSelectedMentor(mentor);
                      }}
                    >
                      Request Guidance
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ask Question Modal */}
      {showNewPostModal && (
        <Modal
          isOpen={showNewPostModal}
          onClose={() => setShowNewPostModal(false)}
          title="Ask a Technical Question"
          description={`Submit your question to ${selectedCommunity?.name || 'the community'} forum.`}
          maxWidth="lg"
        >
          <form onSubmit={handleCreatePost} className="flex flex-col gap-4 mt-2">
            <Input
              label="Question Title"
              type="text"
              placeholder="e.g. How do I configure AWS VPC peering with CIDR blocks?"
              value={newPostTitle}
              onChange={(e) => setNewPostTitle(e.target.value)}
              required
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Detailed Description</label>
              <textarea
                placeholder="Explain the background, error messages, and what solutions you have already tried..."
                rows={5}
                value={newPostContent}
                onChange={(e) => setNewPostContent(e.target.value)}
                required
                className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-3 text-xs text-[#252525] outline-none focus:border-[#252525]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-dark-border">
              <Button variant="secondary" size="md" onClick={() => setShowNewPostModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md">
                Publish Question (+5 pts)
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Request Mentorship Modal */}
      {selectedMentor && (
        <Modal
          isOpen={!!selectedMentor}
          onClose={() => setSelectedMentor(null)}
          title={`Request 1-on-1 Guidance with ${selectedMentor.full_name}`}
          description="Experienced mentors help students with learning roadmaps, resume critiques, and project architectures."
          maxWidth="md"
        >
          <form onSubmit={handleRequestMentorship} className="flex flex-col gap-4 mt-2">
            <Input
              label="Topic of Guidance"
              type="text"
              placeholder="e.g. Cloud Architecture Career Roadmap & Portfolio Review"
              value={mentorTopic}
              onChange={(e) => setMentorTopic(e.target.value)}
              required
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Message / Goals</label>
              <textarea
                placeholder="Share your current educational status, what you want to achieve, and specific questions..."
                rows={4}
                value={mentorMessage}
                onChange={(e) => setMentorMessage(e.target.value)}
                required
                className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-3 text-xs text-[#252525] outline-none focus:border-[#252525]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-dark-border">
              <Button variant="secondary" size="md" onClick={() => setSelectedMentor(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" isLoading={isSubmittingMentorReq}>
                Submit Request
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
