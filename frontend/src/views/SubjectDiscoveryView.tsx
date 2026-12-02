import React, { useState, useEffect } from 'react';
import {
  Layers,
  Star,
  ArrowRight,
  GraduationCap,
  Info,
  BookOpen,
  Compass,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';
import { LoadingState } from '../components/common/LoadingState';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { EducationStream, CareerSubjectMatchResult, Career } from '../types';

export const SubjectDiscoveryView: React.FC = () => {
  const { success, warning } = useToast();

  const [streams, setStreams] = useState<EducationStream[]>([]);
  const [selectedStreamId, setSelectedStreamId] = useState<string>('');
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [results, setResults] = useState<CareerSubjectMatchResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMatching, setIsMatching] = useState(false);

  const [selectedCareer, setSelectedCareer] = useState<Career | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchStreams = async () => {
      try {
        const streamData = await api.getStreams();
        if (!isMounted) return;
        setStreams(streamData);
        if (streamData.length > 0) {
          setSelectedStreamId(streamData[0].id);
          const initialRatings: Record<string, number> = {};
          streamData[0].subjects.forEach((sub: any) => {
            initialRatings[sub.id] = 4;
          });
          setRatings(initialRatings);
        }
      } catch (err) {
        console.error('Failed to load educational streams', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchStreams();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleStreamChange = (streamId: string) => {
    setSelectedStreamId(streamId);
    const stream = streams.find((s) => s.id === streamId);
    if (stream) {
      const newRatings: Record<string, number> = {};
      stream.subjects.forEach((sub) => {
        newRatings[sub.id] = 4;
      });
      setRatings(newRatings);
      setResults([]);
    }
  };

  const handleRatingChange = (subjectId: string, rating: number) => {
    setRatings((prev) => ({ ...prev, [subjectId]: rating }));
  };

  const setAllRatings = (val: number) => {
    const stream = streams.find((s) => s.id === selectedStreamId);
    if (!stream) return;
    const updated: Record<string, number> = {};
    stream.subjects.forEach((sub) => {
      updated[sub.id] = val;
    });
    setRatings(updated);
  };

  const handleCalculateMatches = async () => {
    const stream = streams.find((s) => s.id === selectedStreamId);
    if (!stream) return;

    const payload = stream.subjects.map((s) => ({
      subject_id: s.id,
      interest_rating: ratings[s.id] || 3,
    }));

    setIsMatching(true);
    try {
      const matchResults = await api.matchCareersBySubjects(selectedStreamId, payload);
      setResults(matchResults);
      success('Matches Calculated', `Discovered ${matchResults.length} careers matching your favourite subjects.`);
    } catch (err: any) {
      warning('Match Error', err.message);
    } finally {
      setIsMatching(false);
    }
  };

  const openCareerDetails = async (careerId: string) => {
    setIsLoadingDetails(true);
    try {
      const full = await api.getCareer(careerId);
      setSelectedCareer(full);
    } catch {
      warning('Career Details', 'Could not load complete career profile.');
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const currentStream = streams.find((s) => s.id === selectedStreamId);

  if (isLoading) {
    return <LoadingState rows={3} />;
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8 animate-fade-in">
      {/* Header */}
      <div className="border-b border-[#E2E0D9] pb-5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#E2E0D9] text-[11px] font-medium text-[#686761] mb-2">
          <Layers className="w-3.5 h-3.5 text-[#252525]" />
          <span>Subject-to-Career Mapping</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#252525] tracking-tight">
          Subject Discovery
        </h1>
        <p className="text-xs sm:text-sm text-[#686761] mt-1 max-w-2xl leading-relaxed">
          Select your educational stream and rate your academic interest from 1 to 5 to discover ranked career matches.
        </p>
      </div>

      {/* Stream Selection */}
      <div className="flex flex-col gap-2.5">
        <span className="text-xs font-medium text-[#686761] flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-[#252525]" />
          Select Your Educational Stream
        </span>
        <div className="flex flex-wrap gap-2">
          {streams.map((stream) => {
            const active = selectedStreamId === stream.id;
            return (
              <button
                key={stream.id}
                onClick={() => handleStreamChange(stream.id)}
                className={`text-xs px-3.5 py-2 rounded-xl border transition-all font-medium flex items-center gap-2 ${
                  active
                    ? 'bg-[#252525] text-[#FFFFFF] border-[#252525] font-semibold'
                    : 'bg-[#FFFFFF] border-[#E2E0D9] text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{stream.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Subject Rating Panel (5 cols) */}
        <div className="lg:col-span-5">
          <Card className="p-0 overflow-hidden flex flex-col">
            <div className="p-5 border-b border-[#E2E0D9] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#252525]">Rate Academic Interest</h2>
                <span className="text-[11px] text-[#92918A]">1 (Lowest) to 5 (Highest)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllRatings(5)}
                  className="px-2 py-1 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] text-[11px] text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] transition-colors"
                >
                  All 5
                </button>
                <button
                  type="button"
                  onClick={() => setAllRatings(3)}
                  className="px-2 py-1 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] text-[11px] text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] transition-colors"
                >
                  All 3
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3 max-h-[460px] overflow-y-auto">
              {currentStream?.subjects.map((subject) => {
                const currentRating = ratings[subject.id] || 3;
                return (
                  <div
                    key={subject.id}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-[#252525] truncate block">
                          {subject.name}
                        </span>
                        <span className="text-[10px] text-[#92918A] font-mono">{subject.code}</span>
                      </div>
                      <span className="text-xs font-semibold text-[#252525] inline-flex items-center gap-1 shrink-0 tabular-nums">
                        <Star className="w-3 h-3 fill-current" />
                        {currentRating}/5
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const isSelected = currentRating === star;
                        const isFilled = currentRating >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => handleRatingChange(subject.id, star)}
                            className={`py-1.5 rounded-lg text-xs font-medium transition-all border ${
                              isSelected
                                ? 'bg-[#252525] text-[#FFFFFF] border-[#252525] font-semibold'
                                : isFilled
                                ? 'bg-[#EAE8E1] text-[#252525] border-[#D5D2C9]'
                                : 'bg-[#FFFFFF] text-[#92918A] border-[#E2E0D9] hover:text-[#252525]'
                            }`}
                          >
                            {star}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Bottom Action Area */}
            <div className="sticky bottom-0 p-4 bg-[#FFFFFF] border-t border-[#E2E0D9]">
              <Button
                variant="primary"
                size="lg"
                isLoading={isMatching}
                onClick={handleCalculateMatches}
                className="w-full"
                icon={<Compass className="w-4 h-4" />}
              >
                Discover Careers from Subjects
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Ranked Career Results (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#252525]">Recommended Professions</h2>
            {results.length > 0 && (
              <span className="text-xs text-[#92918A] tabular-nums">
                {results.length} Ranked Matches
              </span>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#E2E0D9] text-xs text-[#686761] leading-relaxed flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#252525] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#252525]">Weighted Subject Scoring:</strong> Matches are computed from your stream subject ratings, skill overlap, and career demand.
            </div>
          </div>

          {results.length > 0 ? (
            <div className="flex flex-col gap-4">
              {results.map((res, i) => (
                <Card key={res.career_id} hover className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-[#252525]">{res.title}</span>
                        <Badge variant="solid" className="tabular-nums">
                          {res.match_percentage}% Match
                        </Badge>
                        <Badge variant="muted">{res.category}</Badge>
                      </div>
                      <p className="text-xs text-[#686761] leading-relaxed">{res.why_matched}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#92918A] bg-[#EEECE6] px-2.5 py-1 rounded-lg border border-[#E2E0D9] tabular-nums shrink-0">
                      #{i + 1}
                    </span>
                  </div>

                  {/* Relevant Subjects */}
                  {res.matched_subjects.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#E2E0D9]">
                      <span className="text-[11px] font-medium text-[#92918A] mr-1">
                        Relevant Subjects:
                      </span>
                      {res.matched_subjects.map((sub, sIdx) => (
                        <span
                          key={sIdx}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-[#EEECE6] border border-[#E2E0D9] text-[#252525]"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Required Skills */}
                  {res.required_skills && res.required_skills.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#92918A] mr-1">
                        Required Skills:
                      </span>
                      {res.required_skills.slice(0, 4).map((sk, skIdx) => (
                        <span
                          key={skIdx}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E2E0D9] text-[#686761]"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#686761] pt-3 border-t border-[#E2E0D9]">
                    <div className="flex flex-wrap items-center gap-4">
                      <span>
                        Demand: <strong className="text-[#252525]">{res.demand_level}</strong>
                      </span>
                      <span>
                        Salary: <strong className="text-[#252525]">{res.average_salary}</strong>
                      </span>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={isLoadingDetails}
                      onClick={() => openCareerDetails(res.career_id)}
                      icon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Roadmap &amp; Profile
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Layers className="w-5 h-5" />}
              title="No Subject Matches Calculated Yet"
              description='Adjust your subject ratings on the left and click "Discover Careers from Subjects" to view ranked recommendations.'
            />
          )}
        </div>
      </div>

      {/* Career Profile & Roadmap Modal */}
      {selectedCareer && (
        <Modal
          isOpen={!!selectedCareer}
          onClose={() => setSelectedCareer(null)}
          title={selectedCareer.title}
          description={`${selectedCareer.category_name} • ${selectedCareer.sector} Sector • ${selectedCareer.work_type}`}
          maxWidth="2xl"
        >
          <div className="flex flex-col gap-5 text-xs text-[#686761] max-h-[70vh] overflow-y-auto pr-2">
            <p className="leading-relaxed bg-[#FAF9F6] p-4 rounded-xl border border-[#E2E0D9] text-[#252525]">
              {selectedCareer.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9]">
                <span className="text-[11px] text-[#92918A] block">Starting Salary (India)</span>
                <span className="text-base font-semibold text-[#252525] mt-0.5 block">
                  {selectedCareer.starting_salary || '₹5-8 LPA'}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9]">
                <span className="text-[11px] text-[#92918A] block">Experienced Salary</span>
                <span className="text-base font-semibold text-[#252525] mt-0.5 block">
                  {selectedCareer.experienced_salary || '₹20-35 LPA'}
                </span>
              </div>
            </div>

            {selectedCareer.roadmap && selectedCareer.roadmap.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[#252525] uppercase tracking-wider mb-2.5">
                  Suggested Learning Roadmap
                </h4>
                <div className="space-y-2.5">
                  {selectedCareer.roadmap.map((step: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-start gap-3"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#252525] text-[#FFFFFF] font-semibold text-xs flex items-center justify-center shrink-0">
                        {step.stage || idx + 1}
                      </span>
                      <div>
                        <div className="font-semibold text-[#252525]">{step.title}</div>
                        <p className="text-[11px] text-[#686761] mt-0.5">{step.description}</p>
                        {step.duration && (
                          <span className="text-[10px] text-[#92918A] mt-1 inline-block">
                            Duration: {step.duration}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-[#252525] uppercase tracking-wider mb-2">
                Required Educational Qualifications
              </h4>
              <ul className="list-disc list-inside space-y-1 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9]">
                {selectedCareer.educational_qualifications?.map((eq, i) => (
                  <li key={i}>{eq}</li>
                ))}
              </ul>
            </div>

            {selectedCareer.exams && selectedCareer.exams.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[#252525] uppercase tracking-wider mb-2">
                  Key Entrance Examinations
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedCareer.exams.map((ex, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9]">
                      <div className="font-semibold text-[#252525]">{ex.exam_name}</div>
                      <div className="text-[11px] text-[#92918A] mt-0.5">{ex.conducting_body}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
