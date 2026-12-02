import React, { useState } from 'react';
import {
  User,
  Mail,
  Lock,
  Phone,
  Calendar,
  MapPin,
  GraduationCap,
  Building2,
  BookOpen,
  Check,
  ArrowRight,
  ArrowLeft,
  Briefcase,
  Globe,
  School,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const EDUCATION_OPTIONS = [
  'Below 10th',
  '10th Pass',
  '11th / 12th',
  'Diploma',
  'Undergraduate',
  'Postgraduate',
  'PhD',
  'Working Professional',
  'Other',
];

const PURPOSE_OPTIONS = [
  'Upgrading my skills',
  'Career guidance',
  'Mastering a skill',
  'Learning new things',
  'Finding my career path',
  'Exploring my interests',
  'Changing my career',
];

const INSTITUTE_TYPES = ['College', 'University', 'Training Centre', 'School'];

export const SignUpModal: React.FC = () => {
  const { authModal, closeAuthModal, openAuthModal, signUp } = useAuth();
  const { warning } = useToast();

  const [role, setRole] = useState<'student' | 'organization' | 'institute'>('student');
  const [step, setStep] = useState<1 | 2>(1);

  // Common Account Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dob, setDob] = useState('');
  const [address, setAddress] = useState('');

  // Student Fields
  const [education, setEducation] = useState('Undergraduate');
  const [institutionName, setInstitutionName] = useState('');
  const [courseBranch, setCourseBranch] = useState('');
  const [yearSemester, setYearSemester] = useState('');
  const [selectedPurposes, setSelectedPurposes] = useState<string[]>(['Career guidance', 'Learning new things']);

  // Organization Fields
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('1-50 employees');
  const [orgLocation, setOrgLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');

  // Institute Fields
  const [instName, setInstName] = useState('');
  const [instType, setInstType] = useState('College');
  const [accreditation, setAccreditation] = useState('');
  const [cityState, setCityState] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const isOpen = authModal === 'signup';

  const togglePurpose = (purpose: string) => {
    setSelectedPurposes((prev) =>
      prev.includes(purpose) ? prev.filter((p) => p !== purpose) : [...prev, purpose]
    );
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      warning('Required Fields Missing', 'Please fill in your name and email address.');
      return;
    }
    if (role === 'student' && !education) {
      warning('Required Fields Missing', 'Please select your current education level.');
      return;
    }
    if (role === 'organization' && !companyName.trim()) {
      warning('Required Fields Missing', 'Please enter your company or organization name.');
      return;
    }
    if (role === 'institute' && !instName.trim()) {
      warning('Required Fields Missing', 'Please enter your institute name.');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      warning('Password Too Short', 'Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      warning('Password Mismatch', 'Password and confirm password do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await signUp({
        role,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone_number: phoneNumber || undefined,
        date_of_birth: role === 'student' ? dob || undefined : undefined,
        address: role === 'student' ? address || undefined : undefined,
        current_education: role === 'student' ? education : undefined,
        institution_name: role === 'student' ? institutionName || undefined : undefined,
        current_course_branch: role === 'student' ? courseBranch || undefined : undefined,
        current_year_semester: role === 'student' ? yearSemester || undefined : undefined,
        purposes: role === 'student' ? selectedPurposes : [],
        company_name: role === 'organization' ? companyName.trim() : undefined,
        industry: role === 'organization' ? industry || undefined : undefined,
        company_size: role === 'organization' ? companySize || undefined : undefined,
        location: role === 'organization' ? orgLocation || undefined : undefined,
        website: role !== 'student' ? website || undefined : undefined,
        description: role !== 'student' ? description || undefined : undefined,
        institute_name: role === 'institute' ? instName.trim() : undefined,
        institute_type: role === 'institute' ? instType : undefined,
        accreditation: role === 'institute' ? accreditation || undefined : undefined,
        city_state: role === 'institute' ? cityState || undefined : undefined,
      });
    } catch {
      // Error handled by AuthContext
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeAuthModal}
      title="Create Your SkillGen Account"
      description={
        step === 1
          ? 'Step 1 of 2: Select Account Role & Profile Details'
          : 'Step 2 of 2: Account Security & Verification'
      }
      maxWidth="xl"
    >
      {/* Progress indicator */}
      <div className="w-full bg-[#EEECE6] h-1.5 rounded-full overflow-hidden mb-5">
        <div
          className="bg-[#252525] h-full transition-all duration-300"
          style={{ width: step === 1 ? '50%' : '100%' }}
        />
      </div>

      {step === 1 ? (
        <form onSubmit={handleNext} className="flex flex-col gap-4">
          {/* Role Selector */}
          <div>
            <label className="text-xs font-semibold text-[#686761] uppercase tracking-wider block mb-2">
              Account Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'student' as const, label: 'Student', icon: <GraduationCap className="w-4 h-4" /> },
                { id: 'organization' as const, label: 'Organization', icon: <Briefcase className="w-4 h-4" /> },
                { id: 'institute' as const, label: 'Institute', icon: <School className="w-4 h-4" /> },
              ].map((item) => {
                const active = role === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRole(item.id)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${active
                        ? 'bg-[#252525] text-[#FFFFFF] border-[#252525] shadow-subtle'
                        : 'bg-[#FAF9F6] text-[#686761] border-[#E2E0D9] hover:bg-[#EAE8E1] hover:text-[#252525]'
                      }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={role === 'student' ? 'Full Name' : 'Contact Person Name'}
              type="text"
              placeholder="e.g. Aryan Kumar"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              leftIcon={<User className="w-4 h-4" />}
            />
            <Input
              label="Email Address"
              type="email"
              placeholder={role === 'student' ? 'aryan@college.edu' : 'contact@domain.com'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              leftIcon={<Mail className="w-4 h-4" />}
            />
          </div>

          {role === 'student' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Phone Number"
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  leftIcon={<Phone className="w-4 h-4" />}
                />
                <Input
                  label="Date of Birth"
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  leftIcon={<Calendar className="w-4 h-4" />}
                />
              </div>

              <Input
                label="Address / City"
                type="text"
                placeholder="e.g. Mumbai, Maharashtra"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                leftIcon={<MapPin className="w-4 h-4" />}
              />

              <div className="border-t border-[#E2E0D9] pt-4 mt-1">
                <h4 className="text-xs font-bold text-[#686761] uppercase tracking-wider mb-3">
                  Educational Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-[#686761] tracking-wide">
                      Current Education <span className="text-[#252525]">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={education}
                        onChange={(e) => setEducation(e.target.value)}
                        className="w-full bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9] rounded-xl py-2.5 px-3.5 text-sm appearance-none outline-none focus:border-[#252525]/60"
                      >
                        {EDUCATION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt} className="bg-[#FFFFFF] text-[#252525]">
                            {opt}
                          </option>
                        ))}
                      </select>
                      <GraduationCap className="w-4 h-4 text-[#92918A] absolute right-3.5 top-3 pointer-events-none" />
                    </div>
                  </div>

                  <Input
                    label="Institution Name (Optional)"
                    type="text"
                    placeholder="College / School name"
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    leftIcon={<Building2 className="w-4 h-4" />}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
                  <Input
                    label="Course / Branch"
                    type="text"
                    placeholder="e.g. Computer Engineering, Science, Arts"
                    value={courseBranch}
                    onChange={(e) => setCourseBranch(e.target.value)}
                    leftIcon={<BookOpen className="w-4 h-4" />}
                  />
                  <Input
                    label="Current Year / Semester"
                    type="text"
                    placeholder="e.g. 3rd Year / 5th Sem"
                    value={yearSemester}
                    onChange={(e) => setYearSemester(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {role === 'organization' && (
            <div className="border-t border-[#E2E0D9] pt-4 mt-1 space-y-3">
              <h4 className="text-xs font-bold text-[#686761] uppercase tracking-wider">
                Organization Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Company / Organization Name"
                  type="text"
                  placeholder="e.g. Acme Technologies Pvt Ltd"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                  leftIcon={<Building2 className="w-4 h-4" />}
                />
                <Input
                  label="Industry"
                  type="text"
                  placeholder="e.g. Software, FinTech, Healthcare"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Location"
                  type="text"
                  placeholder="e.g. Bengaluru, India"
                  value={orgLocation}
                  onChange={(e) => setOrgLocation(e.target.value)}
                  leftIcon={<MapPin className="w-4 h-4" />}
                />
                <Input
                  label="Website"
                  type="url"
                  placeholder="https://company.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  leftIcon={<Globe className="w-4 h-4" />}
                />
              </div>
            </div>
          )}

          {role === 'institute' && (
            <div className="border-t border-[#E2E0D9] pt-4 mt-1 space-y-3">
              <h4 className="text-xs font-bold text-[#686761] uppercase tracking-wider">
                Institute Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Institute Name"
                  type="text"
                  placeholder="e.g. National Institute of Technology"
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  required
                  leftIcon={<School className="w-4 h-4" />}
                />
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#686761]">Institute Type</label>
                  <select
                    value={instType}
                    onChange={(e) => setInstType(e.target.value)}
                    className="w-full bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9] rounded-xl py-2.5 px-3.5 text-sm outline-none focus:border-[#252525]/60"
                  >
                    {INSTITUTE_TYPES.map((t) => (
                      <option key={t} value={t} className="bg-[#FFFFFF] text-[#252525]">
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="City & State"
                  type="text"
                  placeholder="e.g. Pune, Maharashtra"
                  value={cityState}
                  onChange={(e) => setCityState(e.target.value)}
                  leftIcon={<MapPin className="w-4 h-4" />}
                />
                <Input
                  label="Accreditation / Affiliation"
                  type="text"
                  placeholder="e.g. NAAC A+ / AICTE"
                  value={accreditation}
                  onChange={(e) => setAccreditation(e.target.value)}
                />
              </div>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="mt-3 w-full"
            icon={<ArrowRight className="w-4 h-4" />}
          >
            Continue to Security
          </Button>

          <div className="text-center text-xs text-[#686761]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="text-[#252525] font-semibold hover:underline"
            >
              Sign In
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {role === 'student' && (
            <div>
              <h4 className="text-xs font-bold text-[#686761] uppercase tracking-wider mb-2">
                Purpose of Joining SkillGen{' '}
                <span className="text-[#92918A] lowercase">(optional multi-select)</span>
              </h4>
              <div className="flex flex-wrap gap-2">
                {PURPOSE_OPTIONS.map((purpose) => {
                  const isSelected = selectedPurposes.includes(purpose);
                  return (
                    <button
                      key={purpose}
                      type="button"
                      onClick={() => togglePurpose(purpose)}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${isSelected
                          ? 'bg-[#252525] border-[#252525] text-[#FFFFFF] font-medium'
                          : 'bg-[#FAF9F6] border-[#E2E0D9] text-[#686761] hover:bg-[#EAE8E1]'
                        }`}
                    >
                      {isSelected && <Check className="w-3 h-3 text-[#FFFFFF]" />}
                      {purpose}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className={role === 'student' ? 'border-t border-[#E2E0D9] pt-4' : ''}>
            <h4 className="text-xs font-bold text-[#686761] uppercase tracking-wider mb-3">
              Account Security
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Password"
                type="password"
                placeholder="Min 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                leftIcon={<Lock className="w-4 h-4" />}
                helperText="Secured with Argon2 cryptographic hashing"
              />
              <Input
                label="Confirm Password"
                type="password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                leftIcon={<Lock className="w-4 h-4" />}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 mt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setStep(1)}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Back
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="flex-1"
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Complete Registration &amp; Send OTP
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
