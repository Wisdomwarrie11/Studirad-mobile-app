import React from 'react';
import { WorkProfile } from '../../types';

interface CvRendererProps {
  profile: WorkProfile;
}

export const CvRenderer: React.FC<CvRendererProps> = ({ profile }) => {
  const cv = profile.cvData;
  const template = profile.cvTemplateId || 'navy_executive';
  const fullName = cv.fullName || profile.fullName || 'Candidate';
  const headline = cv.headline || profile.headline || profile.qualification;
  const contactItems = [cv.email || profile.email, cv.phone, cv.location].filter(Boolean);

  if (template === 'navy_executive') {
    return (
      <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white text-slate-900 shadow-sm grid grid-cols-1 sm:grid-cols-12 text-left">
        {/* Left Navy Sidebar */}
        <aside className="sm:col-span-4 bg-[#002147] text-white p-5 space-y-5">
          <div>
            <h3 className="text-lg font-extrabold leading-tight break-words">{fullName}</h3>
            {headline && (
              <p className="text-xs font-semibold text-[#f59e0b] mt-1">{headline}</p>
            )}
          </div>

          {contactItems.length > 0 && (
            <div className="space-y-1.5 border-t border-white/15 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">Contact</p>
              {contactItems.map((c, idx) => (
                <p key={idx} className="text-xs text-slate-200 break-all">{c}</p>
              ))}
            </div>
          )}

          {cv.skills?.length > 0 && (
            <div className="space-y-1.5 border-t border-white/15 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">Skills</p>
              <ul className="space-y-1 text-xs text-slate-200">
                {cv.skills.map((s, i) => <li key={i}>• {s}</li>)}
              </ul>
            </div>
          )}

          {cv.certifications?.length > 0 && (
            <div className="space-y-1.5 border-t border-white/15 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">Certifications</p>
              <ul className="space-y-1 text-xs text-slate-200">
                {cv.certifications.map((c, i) => <li key={i}>• {c}</li>)}
              </ul>
            </div>
          )}

          {cv.memberships?.length > 0 && (
            <div className="space-y-1.5 border-t border-white/15 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">Memberships</p>
              <ul className="space-y-1 text-xs text-slate-200">
                {cv.memberships.map((m, i) => <li key={i}>• {m}</li>)}
              </ul>
            </div>
          )}

          {cv.interests?.length > 0 && (
            <div className="space-y-1.5 border-t border-white/15 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">Interests</p>
              <p className="text-xs text-slate-200 leading-relaxed">{cv.interests.join(', ')}</p>
            </div>
          )}
        </aside>

        {/* Main Column */}
        <main className="sm:col-span-8 p-5 sm:p-6 space-y-5 bg-white">
          {cv.summary && (
            <section className="space-y-1.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#002147] border-b-2 border-[#f59e0b] pb-1 inline-block">
                Professional Summary
              </h4>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{cv.summary}</p>
            </section>
          )}

          {cv.experience?.some((e) => e.role || e.organization) && (
            <section className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#002147] border-b-2 border-[#f59e0b] pb-1 inline-block">
                Work Experience
              </h4>
              <div className="space-y-3">
                {cv.experience.filter((e) => e.role || e.organization).map((exp) => (
                  <div key={exp.id} className="space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{exp.role || 'Role'}</p>
                      {exp.period && <span className="text-[11px] font-semibold text-slate-500 shrink-0">{exp.period}</span>}
                    </div>
                    {exp.organization && <p className="text-xs font-semibold text-[#002147]">{exp.organization}</p>}
                    {exp.highlights && <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{exp.highlights}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {cv.education?.some((e) => e.degree || e.institution) && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#002147] border-b-2 border-[#f59e0b] pb-1 inline-block">
                Educational Qualifications
              </h4>
              <div className="space-y-2">
                {cv.education.filter((e) => e.degree || e.institution).map((edu) => (
                  <div key={edu.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{edu.degree}</p>
                      {edu.year && <span className="text-[11px] text-slate-500 shrink-0">{edu.year}</span>}
                    </div>
                    {edu.institution && <p className="text-xs text-slate-600">{edu.institution}</p>}
                    {edu.details && <p className="text-[11px] text-slate-500">{edu.details}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {cv.additionalInfo && (
            <section className="space-y-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#002147] border-b-2 border-[#f59e0b] pb-1 inline-block">
                Additional Information
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{cv.additionalInfo}</p>
            </section>
          )}
        </main>
      </div>
    );
  }

  if (template === 'modern_accent') {
    return (
      <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white text-slate-900 shadow-sm text-left">
        <div className="bg-[#0F766E] text-white p-5 sm:p-6 border-b-4 border-[#f59e0b]">
          <h3 className="text-xl font-extrabold tracking-tight">{fullName}</h3>
          {headline && <p className="text-xs font-semibold text-teal-100 mt-1">{headline}</p>}
          {contactItems.length > 0 && (
            <p className="text-[11px] text-teal-50/90 mt-2.5">{contactItems.join('  •  ')}</p>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {cv.summary && (
            <section className="space-y-1.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E]">
                Professional Summary
              </h4>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{cv.summary}</p>
            </section>
          )}

          {cv.experience?.some((e) => e.role || e.organization) && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E]">
                Work Experience
              </h4>
              <div className="space-y-2.5">
                {cv.experience.filter((e) => e.role || e.organization).map((exp) => (
                  <div key={exp.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{exp.role}</p>
                      {exp.period && <span className="text-[11px] font-semibold text-slate-500">{exp.period}</span>}
                    </div>
                    {exp.organization && <p className="text-xs font-semibold text-[#0F766E]">{exp.organization}</p>}
                    {exp.highlights && <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{exp.highlights}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {cv.education?.some((e) => e.degree || e.institution) && (
            <section className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E]">
                Educational Qualifications
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {cv.education.filter((e) => e.degree || e.institution).map((edu) => (
                  <div key={edu.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-bold text-slate-900">{edu.degree}</p>
                    <p className="text-xs text-slate-600">{edu.institution}</p>
                    {edu.year && <p className="text-[11px] text-[#0F766E] font-semibold mt-0.5">{edu.year}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {cv.certifications?.length > 0 && (
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E] mb-1.5">
                  Certifications
                </h4>
                <ul className="text-xs text-slate-700 space-y-1">
                  {cv.certifications.map((c, i) => <li key={i}>• {c}</li>)}
                </ul>
              </div>
            )}
            {cv.memberships?.length > 0 && (
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E] mb-1.5">
                  Memberships
                </h4>
                <ul className="text-xs text-slate-700 space-y-1">
                  {cv.memberships.map((m, i) => <li key={i}>• {m}</li>)}
                </ul>
              </div>
            )}
            {cv.skills?.length > 0 && (
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E] mb-1.5">
                  Skills
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed">{cv.skills.join(' · ')}</p>
              </div>
            )}
            {cv.interests?.length > 0 && (
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 pl-2.5 border-l-4 border-[#0F766E] mb-1.5">
                  Interests
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed">{cv.interests.join(' · ')}</p>
              </div>
            )}
          </div>

          {cv.additionalInfo && (
            <section className="space-y-1 border-t border-slate-200 pt-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Additional Information</h4>
              <p className="text-xs text-slate-600 whitespace-pre-line">{cv.additionalInfo}</p>
            </section>
          )}
        </div>
      </div>
    );
  }

  if (template === 'clinical_editorial') {
    return (
      <div className="w-full rounded-2xl overflow-hidden border border-amber-200/80 bg-[#FFFDF9] text-slate-900 shadow-sm p-5 sm:p-7 space-y-5 text-left">
        <header className="text-center border-t-4 border-b border-amber-700 py-4 space-y-1">
          <h3 className="text-2xl font-serif font-bold text-slate-900">{fullName}</h3>
          {headline && <p className="text-xs font-serif italic text-amber-800">{headline}</p>}
          {contactItems.length > 0 && (
            <p className="text-[11px] text-slate-600 pt-1">{contactItems.join('  ·  ')}</p>
          )}
        </header>

        {cv.summary && (
          <section className="space-y-1.5">
            <h4 className="text-xs font-serif font-bold uppercase tracking-widest text-amber-800 border-b border-amber-300 pb-1">
              Professional Profile
            </h4>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{cv.summary}</p>
          </section>
        )}

        {cv.experience?.some((e) => e.role || e.organization) && (
          <section className="space-y-2.5">
            <h4 className="text-xs font-serif font-bold uppercase tracking-widest text-amber-800 border-b border-amber-300 pb-1">
              Clinical & Work History
            </h4>
            {cv.experience.filter((e) => e.role || e.organization).map((exp) => (
              <div key={exp.id} className="space-y-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">{exp.role}</p>
                  {exp.period && <span className="text-[11px] italic text-slate-500">{exp.period}</span>}
                </div>
                {exp.organization && <p className="text-xs font-semibold text-amber-900">{exp.organization}</p>}
                {exp.highlights && <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{exp.highlights}</p>}
              </div>
            ))}
          </section>
        )}

        {cv.education?.some((e) => e.degree || e.institution) && (
          <section className="space-y-2">
            <h4 className="text-xs font-serif font-bold uppercase tracking-widest text-amber-800 border-b border-amber-300 pb-1">
              Education
            </h4>
            {cv.education.filter((e) => e.degree || e.institution).map((edu) => (
              <div key={edu.id} className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">{edu.degree}</p>
                  <p className="text-xs text-slate-600">{edu.institution}</p>
                </div>
                {edu.year && <span className="text-[11px] text-slate-500 shrink-0">{edu.year}</span>}
              </div>
            ))}
          </section>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-amber-200">
          {cv.certifications?.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase text-amber-900 mb-1">Certifications</p>
              <p className="text-xs text-slate-700">{cv.certifications.join(', ')}</p>
            </div>
          )}
          {cv.memberships?.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase text-amber-900 mb-1">Memberships</p>
              <p className="text-xs text-slate-700">{cv.memberships.join(', ')}</p>
            </div>
          )}
          {cv.skills?.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase text-amber-900 mb-1">Core Competencies</p>
              <p className="text-xs text-slate-700">{cv.skills.join(', ')}</p>
            </div>
          )}
          {cv.interests?.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase text-amber-900 mb-1">Interests</p>
              <p className="text-xs text-slate-700">{cv.interests.join(', ')}</p>
            </div>
          )}
        </div>

        {cv.additionalInfo && (
          <p className="text-xs text-slate-600 border-t border-amber-200 pt-2 whitespace-pre-line">
            {cv.additionalInfo}
          </p>
        )}
      </div>
    );
  }

  // swiss_grid
  return (
    <div className="w-full rounded-2xl overflow-hidden border border-slate-300 bg-white text-slate-900 shadow-sm p-5 sm:p-6 space-y-5 text-left">
      <div className="border-t-[6px] border-slate-900 pt-4 pb-3 border-b border-slate-200">
        <h3 className="text-xl font-black uppercase tracking-tight text-slate-900">{fullName}</h3>
        {headline && <p className="text-xs font-bold text-slate-600 mt-0.5">{headline}</p>}
        {contactItems.length > 0 && (
          <p className="text-[11px] font-mono text-slate-500 mt-2">{contactItems.join(' / ')}</p>
        )}
      </div>

      {cv.summary && (
        <section className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <h4 className="sm:col-span-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
            Summary
          </h4>
          <p className="sm:col-span-9 text-xs text-slate-700 leading-relaxed whitespace-pre-line">{cv.summary}</p>
        </section>
      )}

      {cv.experience?.some((e) => e.role || e.organization) && (
        <section className="grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-slate-200 pt-3">
          <h4 className="sm:col-span-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
            Experience
          </h4>
          <div className="sm:col-span-9 space-y-3">
            {cv.experience.filter((e) => e.role || e.organization).map((exp) => (
              <div key={exp.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">{exp.role}</p>
                  {exp.period && <span className="text-[11px] font-mono text-slate-500">{exp.period}</span>}
                </div>
                {exp.organization && <p className="text-xs text-slate-600 font-medium">{exp.organization}</p>}
                {exp.highlights && <p className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">{exp.highlights}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {cv.education?.some((e) => e.degree || e.institution) && (
        <section className="grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-slate-200 pt-3">
          <h4 className="sm:col-span-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
            Education
          </h4>
          <div className="sm:col-span-9 space-y-2">
            {cv.education.filter((e) => e.degree || e.institution).map((edu) => (
              <div key={edu.id} className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">{edu.degree}</p>
                  <p className="text-xs text-slate-600">{edu.institution}</p>
                </div>
                {edu.year && <span className="text-[11px] font-mono text-slate-500">{edu.year}</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      {(cv.certifications?.length > 0 || cv.memberships?.length > 0 || cv.skills?.length > 0 || cv.interests?.length > 0) && (
        <section className="grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-slate-200 pt-3">
          <h4 className="sm:col-span-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
            Credentials
          </h4>
          <div className="sm:col-span-9 space-y-1.5 text-xs text-slate-700">
            {cv.certifications?.length > 0 && <p><strong>Certifications:</strong> {cv.certifications.join(', ')}</p>}
            {cv.memberships?.length > 0 && <p><strong>Memberships:</strong> {cv.memberships.join(', ')}</p>}
            {cv.skills?.length > 0 && <p><strong>Skills:</strong> {cv.skills.join(', ')}</p>}
            {cv.interests?.length > 0 && <p><strong>Interests:</strong> {cv.interests.join(', ')}</p>}
            {cv.additionalInfo && <p><strong>Notes:</strong> {cv.additionalInfo}</p>}
          </div>
        </section>
      )}
    </div>
  );
};
