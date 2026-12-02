import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Compass, GraduationCap, Users, Trophy, ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../common/Button';

interface WelcomeOnboardingProps {
  onSelectFeature: (view: string) => void;
}

export const WelcomeOnboarding: React.FC<WelcomeOnboardingProps> = ({ onSelectFeature }) => {
  const { user, selectPrimaryPurpose, completeOnboarding } = useAuth();
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const features = [
    {
      id: 'career_guidance',
      viewKey: 'careers',
      title: 'Career Guidance',
      subtitle: 'Identify your true potential',
      description: 'Discover professions tailored to your academic interests, personality traits, problem-solving skills, and ambitions.',
      icon: <Compass className="w-8 h-8 text-[#252525]" />,
      badge: 'Intelligent Guidance',
      color: 'from-brand-600/20 to-purple-900/30 border-[#D5D2C9] hover:border-brand-500',
      actionText: 'Start Career Assessment',
    },
    {
      id: 'certified_courses',
      viewKey: 'courses',
      title: 'Explore Certified Courses',
      subtitle: 'Industry-recognized credentials',
      description: 'Discover certified external courses from Coursera, edX, NPTEL, Cisco, AWS Skill Builder, and Microsoft Learn.',
      icon: <GraduationCap className="w-8 h-8 text-[#252525]" />,
      badge: 'Verified Catalogs',
      color: 'from-sky-600/20 to-blue-900/30 border-sky-500/40 hover:border-sky-500',
      actionText: 'Discover Courses',
    },
    {
      id: 'communities',
      viewKey: 'communities',
      title: 'Join Communities',
      subtitle: 'Collaborate and grow with peers',
      description: 'Connect with experienced students, join real-time chat channels, ask questions in discussion forums, and get 1-on-1 mentorship.',
      icon: <Users className="w-8 h-8 text-[#252525]" />,
      badge: 'Active Peer Network',
      color: 'from-emerald-600/20 to-teal-900/30 border-emerald-500/40 hover:border-emerald-500',
      actionText: 'Explore Communities',
    },
    {
      id: 'hackathons',
      viewKey: 'hackathons',
      title: 'Hackathons & Competitions',
      subtitle: 'Build, showcase, and win prizes',
      description: 'Discover national and global hackathons, form student teams with complementary skills, and showcase your project deployments.',
      icon: <Trophy className="w-8 h-8 text-[#686761]" />,
      badge: 'Student Opportunities',
      color: 'from-amber-600/20 to-orange-900/30 border-amber-500/40 hover:border-amber-500',
      actionText: 'Browse Hackathons',
    },
  ];

  const handleCardClick = async (feature: typeof features[0]) => {
    setSelectedCard(feature.id);
    setIsLoading(true);
    try {
      await selectPrimaryPurpose(feature.title);
      onSelectFeature(feature.viewKey);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDirectDashboard = async () => {
    setIsLoading(true);
    try {
      await completeOnboarding();
      onSelectFeature('overview');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center py-12 px-4 sm:px-6 max-w-6xl mx-auto">
      {/* Top Banner */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center max-w-2xl mb-12"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] text-xs font-semibold mb-4">
          <Sparkles className="w-4 h-4 text-[#252525]" />
          <span>New Student Onboarding</span>
        </div>
        <h1 className="font-serif-editorial text-3xl sm:text-5xl font-extrabold text-[var(--text-primary)] tracking-tight mb-4">
          Welcome to <span className="bg-gradient-to-r from-brand-400 via-brand-accent to-brand-cyan bg-clip-text text-transparent">SkillGen</span>!
        </h1>
        <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
          &ldquo;Your journey towards discovering your potential starts here.&rdquo;
        </p>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-2">
          Select what you came here to explore first. You can always explore other sections freely at any time.
        </p>
      </motion.div>

      {/* 4 Major Interactive Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 w-full mb-10">
        {features.map((feature, idx) => (
          <motion.div
            key={feature.id}
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.1, duration: 0.3 }}
            onClick={() => handleCardClick(feature)}
            className={`group relative p-6 sm:p-7 rounded-2xl bg-gradient-to-br ${feature.color} border cursor-pointer backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl flex flex-col justify-between`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-dark-surface/80 rounded-xl border border-[#252525]/10 group-hover:scale-110 transition-transform">
                  {feature.icon}
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FFFFFF]/40 text-[var(--text-secondary)] border border-[#252525]/10">
                  {feature.badge}
                </span>
              </div>
              <h3 className="text-xl font-bold text-[var(--text-primary)] group-hover:text-[#252525] transition-colors">
                {feature.title}
              </h3>
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">{feature.subtitle}</p>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-6">{feature.description}</p>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#252525]/10">
              <span className="text-xs font-semibold text-[#252525] group-hover:translate-x-1 transition-transform inline-flex items-center gap-1.5">
                {feature.actionText} <ArrowRight className="w-4 h-4" />
              </span>
              {selectedCard === feature.id && (
                <CheckCircle2 className="w-5 h-5 text-[#252525] animate-pulse" />
              )}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Bottom Direct Skip to Dashboard */}
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <Button
          variant="secondary"
          size="md"
          isLoading={isLoading}
          onClick={handleDirectDashboard}
        >
          Skip to Personal Dashboard
        </Button>
      </div>
    </div>
  );
};
