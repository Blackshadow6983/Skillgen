import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  PlayCircle,
  Search,
  Star,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

const toYoutubeEmbed = (url?: string) => {
  if (!url) return null;
  const m = url.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
};

export const CreatorDiscoveryView: React.FC = () => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { success, warning } = useToast();

  const [creators, setCreators] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCreator, setSelectedCreator] = useState<any>(null);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);

  const loadCreators = async (q?: string) => {
    try {
      const list = await api.listCreators(q).catch(() => []);
      setCreators(list || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadCreators(search);
  }, [isAuthenticated, search]);

  const handleFollow = async (creatorId: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await api.toggleFollowCreator(creatorId);
      success(res.following ? 'Following Creator' : 'Unfollowed Creator', '');
      loadCreators(search);
      if (selectedCreator?.id === creatorId) {
        const updated = await api.getCreatorDetail(creatorId).catch(() => null);
        if (updated) setSelectedCreator(updated);
      }
    } catch (err: any) {
      warning('Action Failed', err.message);
    }
  };

  const openCreatorProfile = async (creatorId: string) => {
    try {
      const detail = await api.getCreatorDetail(creatorId);
      setSelectedCreator(detail);
      setActiveVideoUrl(null);
    } catch {
      warning('Unable to load creator', 'Please try again.');
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <Video className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#252525]">Content Creators</h1>
            <p className="text-sm text-[#686761]">
              Discover verified educators, follow their profiles, watch educational videos, and explore published courses &amp; materials
            </p>
          </div>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#92918A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search creators or skills..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] focus:outline-none"
          />
        </div>
      </div>

      {/* Creator Directory */}
      {creators.length === 0 ? (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-8 text-center text-sm text-[#686761]">
          No creators matched your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {creators.map((c) => (
            <div key={c.id} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-base text-[#252525] flex items-center gap-1.5">
                    {c.display_name}
                    {c.is_verified && <CheckCircle2 className="w-4 h-4 text-[#252525]" />}
                  </h3>
                  <span className="text-xs px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525] flex items-center gap-1 shrink-0">
                    <Users className="w-3 h-3" /> {c.followers_count || 0}
                  </span>
                </div>
                <p className="text-xs text-[#686761] line-clamp-2">{c.bio || c.qualifications || 'Verified SkillGen Educator'}</p>
                <div className="flex flex-wrap gap-1">
                  {(c.expertise || []).slice(0, 4).map((ex: string) => (
                    <span key={ex} className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E2E0D9] text-[11px] text-[#252525]">
                      {ex}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#686761] pt-1">
                  <span>{c.published_courses_count || 0} Courses</span>
                  <span>•</span>
                  <span>{c.videos_count || 0} Videos</span>
                  {c.quality_score > 0 && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-0.5 text-[#252525] font-medium">
                        <Star className="w-3 h-3" /> {Number(c.quality_score).toFixed(1)}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#E2E0D9]">
                <button
                  onClick={() => openCreatorProfile(c.id)}
                  className="text-xs font-medium text-[#252525] underline"
                >
                  View Profile &amp; Content
                </button>
                <button
                  onClick={() => handleFollow(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    c.is_following
                      ? 'bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]'
                      : 'bg-[#252525] text-white'
                  }`}
                >
                  {c.is_following ? 'Following' : 'Follow'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Selected Creator Profile & Published Content */}
      {selectedCreator && (
        <div className="bg-white border border-[#252525] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E2E0D9] pb-4">
            <div className="space-y-1">
              <h3 className="font-bold text-lg text-[#252525] flex items-center gap-2">
                <Award className="w-5 h-5" />
                {selectedCreator.display_name}
                {selectedCreator.is_verified && <CheckCircle2 className="w-4 h-4 text-[#252525]" />}
              </h3>
              {selectedCreator.qualifications && (
                <div className="text-xs font-medium text-[#252525]">{selectedCreator.qualifications}</div>
              )}
              <p className="text-xs text-[#686761]">{selectedCreator.bio || 'SkillGen Educator'}</p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#686761]">
                <span>{selectedCreator.followers_count || 0} followers</span>
                <span>•</span>
                <span>Quality Score: {Number(selectedCreator.quality_score || 0).toFixed(1)}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleFollow(selectedCreator.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  selectedCreator.is_following
                    ? 'bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]'
                    : 'bg-[#252525] text-white'
                }`}
              >
                {selectedCreator.is_following ? 'Following' : 'Follow'}
              </button>
              <button
                onClick={() => setSelectedCreator(null)}
                className="text-xs px-3 py-1.5 rounded-lg border border-[#E2E0D9] text-[#252525]"
              >
                Close
              </button>
            </div>
          </div>

          {activeVideoUrl && (
            <div className="rounded-xl overflow-hidden border border-[#E2E0D9] bg-[#FAF9F6] p-3 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-[#252525]">Video Player</span>
                <button onClick={() => setActiveVideoUrl(null)} className="text-[#686761] underline">
                  Hide Player
                </button>
              </div>
              {toYoutubeEmbed(activeVideoUrl) ? (
                <iframe
                  src={toYoutubeEmbed(activeVideoUrl)!}
                  className="w-full h-64 sm:h-80 rounded-lg border border-[#E2E0D9]"
                  allowFullScreen
                  title="Educational Video"
                />
              ) : (
                <a
                  href={activeVideoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#252525] underline"
                >
                  Open Video Resource <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Published Courses */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#686761] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" /> Published Courses ({(selectedCreator.courses || []).length})
            </h4>
            {(selectedCreator.courses || []).length === 0 ? (
              <p className="text-xs text-[#92918A]">No published courses yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(selectedCreator.courses || []).map((course: any) => (
                  <div key={course.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] space-y-1">
                    <div className="font-semibold text-[#252525]">{course.title}</div>
                    {course.description && <p className="text-[#686761] line-clamp-2">{course.description}</p>}
                    <div className="text-[#686761]">
                      {course.difficulty} • {course.enrollment_count || 0} enrolled • Rating {Number(course.avg_rating || 0).toFixed(1)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Educational Videos */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#686761] flex items-center gap-1.5">
              <PlayCircle className="w-3.5 h-3.5" /> Educational Videos ({(selectedCreator.videos || []).length})
            </h4>
            {(selectedCreator.videos || []).length === 0 ? (
              <p className="text-xs text-[#92918A]">No published videos yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(selectedCreator.videos || []).map((vid: any) => (
                  <div key={vid.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#252525]">{vid.title}</div>
                      <div className="text-[#686761] mt-0.5">{vid.category} • {vid.difficulty}</div>
                    </div>
                    {vid.youtube_url && (
                      <button
                        onClick={() => setActiveVideoUrl(vid.youtube_url)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#252525] text-white text-[11px] font-medium shrink-0 flex items-center gap-1"
                      >
                        <PlayCircle className="w-3.5 h-3.5" /> Watch
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Published Learning Materials */}
          {(selectedCreator.materials || []).length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#686761] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Published Learning Materials ({selectedCreator.materials.length})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {selectedCreator.materials.map((mat: any) => (
                  <a
                    key={mat.id}
                    href={mat.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between hover:bg-[#EEECE6]"
                  >
                    <span className="font-medium text-[#252525]">{mat.title} ({mat.material_type})</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#686761]" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Ratings & Reviews */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#686761] flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5" /> Ratings &amp; Reviews ({(selectedCreator.reviews || []).length})
            </h4>
            {(selectedCreator.reviews || []).length === 0 ? (
              <p className="text-xs text-[#92918A]">No reviews yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {selectedCreator.reviews.map((rev: any) => (
                  <div key={rev.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                    <div className="font-semibold text-[#252525]">Rating: {rev.rating}/5</div>
                    {rev.comment && <p className="text-[#686761] mt-0.5">{rev.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
