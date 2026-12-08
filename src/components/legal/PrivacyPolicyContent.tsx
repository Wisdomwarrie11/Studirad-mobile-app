import React from 'react';

interface PrivacyPolicyContentProps {
  onNavigateDeleteAccount?: () => void;
  compact?: boolean;
}

export const PrivacyPolicyContent: React.FC<PrivacyPolicyContentProps> = ({
  onNavigateDeleteAccount,
  compact = false,
}) => {
  const sectionClass = compact ? 'space-y-1.5' : 'space-y-2';
  const headingClass = compact
    ? 'font-bold text-slate-900 dark:text-white text-xs sm:text-sm'
    : 'font-bold text-slate-900 dark:text-white text-sm sm:text-base';
  const subheadingClass = 'font-semibold text-slate-800 dark:text-slate-100 mt-2 mb-1';

  return (
    <div className={`space-y-4 ${compact ? 'text-xs sm:text-sm' : 'text-sm'} leading-relaxed text-slate-600 dark:text-slate-300`}>
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className={`${compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'} font-extrabold text-slate-900 dark:text-white tracking-tight`}>
          STUDIRAD PRIVACY POLICY
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          <strong className="text-slate-700 dark:text-slate-200">Effective date:</strong> 8 December 2026
        </p>
      </div>

      <section className={sectionClass}>
        <h3 className={headingClass}>1. Introduction</h3>
        <p>
          StudiRad (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is an educational and professional development platform designed for radiography students and professionals.
        </p>
        <p>
          This Privacy Policy explains how StudiRad collects, uses, stores, protects and manages personal information when you use our website and mobile application.
        </p>
        <p>
          By using StudiRad, you acknowledge the practices described in this policy.
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>2. Information We Collect</h3>
        <p>Depending on how you use StudiRad, we may collect the following information:</p>

        <div>
          <h4 className={subheadingClass}>Account Information</h4>
          <ul className="list-disc pl-5 space-y-1">
            <li>Name</li>
            <li>Email address</li>
            <li>Authentication information</li>
            <li>Profile information voluntarily provided by users</li>
          </ul>
        </div>

        <div>
          <h4 className={subheadingClass}>Learning and Usage Information</h4>
          <ul className="list-disc pl-5 space-y-1">
            <li>Courses and learning materials accessed</li>
            <li>Learning activities and interactions</li>
            <li>Questions submitted to the AI Tutor</li>
            <li>User feedback and support requests</li>
          </ul>
        </div>

        <div>
          <h4 className={subheadingClass}>User-Submitted Content</h4>
          <ul className="list-disc pl-5 space-y-1">
            <li>Documents and files uploaded by users</li>
            <li>Information included in messages, questions or other submissions</li>
          </ul>
        </div>

        <div>
          <h4 className={subheadingClass}>Technical Information</h4>
          <ul className="list-disc pl-5 space-y-1">
            <li>Device and application information</li>
            <li>Log and diagnostic information</li>
            <li>Information necessary to maintain application security and functionality</li>
          </ul>
        </div>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>3. How We Use Your Information</h3>
        <p>We use collected information to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Create and manage user accounts.</li>
          <li>Provide access to learning materials, courses and educational resources.</li>
          <li>Deliver AI-assisted learning features.</li>
          <li>Store and process user-uploaded documents.</li>
          <li>Improve application performance and user experience.</li>
          <li>Respond to enquiries and provide technical support.</li>
          <li>Maintain platform security and prevent misuse.</li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>4. Third-Party Services</h3>
        <p>StudiRad uses third-party technology providers to support its services. These may include:</p>
        <p>
          <strong className="text-slate-900 dark:text-white">Firebase (Google):</strong> Used for user authentication, account management and associated application data.
        </p>
        <p>
          <strong className="text-slate-900 dark:text-white">Google Gemini:</strong> Used to provide AI-assisted educational features. Information submitted to the AI Tutor may be processed by Google&apos;s AI services.
        </p>
        <p>
          <strong className="text-slate-900 dark:text-white">Cloudinary:</strong> Used for cloud-based storage and delivery of user-uploaded files and other media where applicable.
        </p>
        <p>
          These providers process information according to their respective privacy policies and applicable service arrangements.
        </p>
        <p>
          We do not include Paystack payment processing in the current version of the StudiRad mobile application.
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>5. Data Sharing</h3>
        <p>We do not sell users&apos; personal information.</p>
        <p>
          We may share information with service providers where necessary to operate, maintain and improve StudiRad.
        </p>
        <p>
          Information may also be disclosed where required by applicable law or where necessary to protect the security and rights of users and StudiRad.
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>6. Data Storage and Security</h3>
        <p>
          We use third-party infrastructure and appropriate security measures to protect information against unauthorised access, alteration, disclosure or destruction.
        </p>
        <p>
          However, no method of electronic storage or internet transmission can be guaranteed to be completely secure.
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>7. Account Deletion</h3>
        <p>
          Users can delete their accounts through the account deletion feature available within the StudiRad application.
        </p>
        <p>
          When an account is deleted, the associated Firebase account and personal data linked to that account are permanently deleted through our account deletion process.
        </p>
        <p>
          Users who no longer have access to the application can also request account and associated data deletion through our website:
        </p>
        <p>
          {onNavigateDeleteAccount ? (
            <button
              type="button"
              onClick={onNavigateDeleteAccount}
              className="text-[#f59e0b] font-bold hover:underline cursor-pointer break-all text-left"
            >
              https://studirad.org/delete-account
            </button>
          ) : (
            <a
              href="https://studirad.org/delete-account"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#f59e0b] font-bold hover:underline break-all"
            >
              https://studirad.org/delete-account
            </a>
          )}
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>8. Children&apos;s Privacy</h3>
        <p>
          StudiRad is primarily intended for radiography students and professionals. We do not knowingly collect personal information from children in violation of applicable laws.
        </p>
        <p>
          Parents or guardians who believe that a child has provided personal information inappropriately may contact us.
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>9. Your Privacy Rights</h3>
        <p>Depending on applicable law, users may have the right to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Request access to their personal information.</li>
          <li>Request correction of inaccurate information.</li>
          <li>Request deletion of their accounts and associated personal information.</li>
          <li>Ask questions about how their information is processed.</li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>10. Changes to This Policy</h3>
        <p>
          We may update this Privacy Policy when our services, technology or legal obligations change.
        </p>
        <p>
          Any updated version will be published on our website with a revised effective date.
        </p>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>11. Contact Us</h3>
        <p>For questions, complaints or privacy-related requests, contact:</p>
        <div className="space-y-1 pt-0.5">
          <p className="font-bold text-slate-900 dark:text-white">StudiRad</p>
          <p>
            Website:{' '}
            <a
              href="https://studirad.org"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#f59e0b] font-bold hover:underline"
            >
              https://studirad.org
            </a>
          </p>
          <p>
            Email:{' '}
            <a href="mailto:support@studirad.org" className="text-[#f59e0b] font-bold hover:underline">
              support@studirad.org
            </a>
          </p>
        </div>
      </section>
    </div>
  );
};
