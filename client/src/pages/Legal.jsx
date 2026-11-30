import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Sun, Moon } from 'lucide-react';
import useTheme from '../hooks/useTheme';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { SITE } from '../constants/site';
import { analyticsEnabled } from '../utils/analytics';
import './legal.css';

// ── Content ───────────────────────────────────────────────────────────────
// Each section has a heading and a list of blocks. A block is a paragraph (string)
// or { list: [...] } for bullet points.

const PRIVACY = [
  {
    heading: 'The short version',
    blocks: [
      'Midway helps people find a fair place to meet. You do not need an account. We do not sell your information, and we do not show ads or use advertising or tracking cookies.',
    ],
  },
  {
    heading: 'What we use to make Midway work',
    blocks: [
      { list: [
        'Locations and search choices: the addresses or areas you type, the type of place, how you are travelling and the meeting time. They are sent to our server and passed to Google Maps services to find coordinates, nearby places, photos and travel times. We use them only to answer your search.',
        'Your current location: only if you press "Use my location" and allow it in your browser. Your coordinates are turned into an address and are not kept.',
        'Shared links: the address of a results page contains your search (the locations, place type and so on). Anyone you send the link to can see those details, so share links only with people you trust.',
        'Saved on your device: your light or dark choice, the width of the results panel and the fact that you have seen our cookie notice. This stays in your browser and is never sent to us.',
      ] },
      'Our server answers each request and does not store searches in a database. Our hosting provider may keep ordinary technical logs (for example the time of a request and the page address) for a limited period for security and reliability.',
    ],
  },
  {
    heading: 'Other companies that help us',
    blocks: [
      { list: [
        'Google Maps Platform provides maps, address search, place details, photos, reviews and travel times. Google receives the information needed to do this, and its own privacy policy applies.',
        'Google Fonts delivers the fonts used on the site. Google can see your IP address when your browser loads them.',
        'Google Gemini may be used to draft short pieces of text, such as an invitation message. Only the place name, its address and the travel times are sent.',
        'Vercel hosts the website and our server.',
        ...(analyticsEnabled ? ['Umami provides our anonymous visit and action counts.'] : []),
      ] },
      'These companies handle information under their own terms and privacy policies.',
    ],
  },
  {
    heading: 'Cookies',
    blocks: [
      'Midway does not set advertising or tracking cookies. Google Maps may use cookies or similar technology so that the map works. You can block or delete cookies in your browser settings, although the map may not work properly without them.',
    ],
  },
  {
    heading: 'Analytics',
    blocks: [
      ...(analyticsEnabled
        ? [
            'We use Umami, a privacy-focused tool, to count visits and actions anonymously: which pages are viewed, how many searches are made, the type of place and way of travelling chosen, and which buttons are tapped (for example Directions or Share). This helps us see what works and fix what does not.',
            { list: [
              'It does not use cookies and does not follow you across other websites.',
              'It respects your browser\'s "Do Not Track" setting.',
              'We never send the addresses or text you type, and the search details in the page address are left out.',
            ] },
          ]
        : ['We do not currently use analytics. If we add privacy-friendly analytics in the future, we will say so on this page first.']),
    ],
  },
  {
    heading: 'How long we keep information',
    blocks: [
      'We do not keep your searches. Technical logs are kept by our hosting provider for a limited time. Anything saved in your browser stays there until you clear it.',
    ],
  },
  {
    heading: 'Your choices',
    blocks: [
      { list: [
        'Say no to location access in your browser, and type your address instead.',
        'Clear your browser storage and cookies at any time to remove what is saved on your device.',
        'Think before sharing a results link, since it contains your search.',
      ] },
    ],
  },
  {
    heading: 'Children',
    blocks: [
      'Midway is not meant for children under 13, and we do not knowingly collect information from them.',
    ],
  },
  {
    heading: 'Changes to this policy',
    blocks: [
      'We may update this policy as Midway changes. The date at the top shows when it was last updated.',
    ],
  },
];

const TERMS = [
  {
    heading: 'Using Midway',
    blocks: [
      'Midway is a free tool that suggests places to meet. By using it you agree to these terms. If you do not agree, please do not use the site.',
    ],
  },
  {
    heading: 'Suggestions are a guide',
    blocks: [
      'Places, opening hours, prices, ratings, reviews, photos and travel times come from Google and other sources and are estimates. Traffic, closures and conditions change. A place being suggested as "fair" is based on estimated travel times and may not suit everyone. Please check details before you travel.',
    ],
  },
  {
    heading: 'Meeting safely',
    blocks: [
      'If you are meeting someone you do not know well, choose a public place, tell a friend where you are going, and use your own judgement. Midway does not check or recommend the people or places you meet.',
    ],
  },
  {
    heading: 'Fair use',
    blocks: [
      'Please use Midway in a lawful and reasonable way. You must not:',
      { list: [
        'send automated or very large numbers of requests, or try to overload or disrupt the service;',
        'try to get around limits, security or access controls;',
        'copy or resell the service, or collect its content in bulk.',
      ] },
    ],
  },
  {
    heading: 'Other services',
    blocks: [
      'Midway uses and links to services run by others, including Google Maps and ride apps. Their own terms apply when you use them, and we are not responsible for them.',
    ],
  },
  {
    heading: 'Content and ownership',
    blocks: [
      'The Midway name, design and software belong to us. Place information, photos and reviews belong to Google, the places and the people who posted them. Editor\'s Picks are our opinion and are not paid advertisements.',
    ],
  },
  {
    heading: 'No warranty and limits on liability',
    blocks: [
      'Midway is provided "as is" and "as available". We do not promise that it will always work, be free of errors, or be accurate. To the fullest extent the law allows, we are not responsible for losses or problems that come from using Midway or from relying on its suggestions, including wasted trips, closed places or missed meetings.',
    ],
  },
  {
    heading: 'Changes',
    blocks: [
      'We may change or stop Midway, and update these terms, at any time. The date at the top shows when they were last updated. Using the site after a change means you accept the new terms.',
    ],
  },
];

// ── Layout ────────────────────────────────────────────────────────────────

const LegalPage = ({ title, intro, sections, otherLink }) => {
  const { isDark, toggleTheme } = useTheme();
  useDocumentTitle(`${title} · ${SITE.name}`);

  return (
    <div className="legal-page">
      <header className="legal-bar">
        <Link to="/dashboard" className="legal-logo">{SITE.name}</Link>
        <div className="legal-bar-right">
          <Link to="/dashboard" className="legal-back"><ArrowLeft size={16} /> Back to Midway</Link>
          <button
            type="button"
            className="legal-theme"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </header>

      <main className="legal-main">
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {SITE.legalUpdated}</p>
        <p className="legal-intro">{intro}</p>

        {sections.map((section) => (
          <section key={section.heading} className="legal-section">
            <h2>{section.heading}</h2>
            {section.blocks.map((block, i) => (
              typeof block === 'string'
                ? <p key={i}>{block}</p>
                : <ul key={i}>{block.list.map((item) => <li key={item}>{item}</li>)}</ul>
            ))}
          </section>
        ))}

        {SITE.contactEmail && (
          <section className="legal-section">
            <h2>Contact</h2>
            <p>Questions about this page? Email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.</p>
          </section>
        )}

        <p className="legal-other">
          <Link to={otherLink.to}>{otherLink.label}</Link>
        </p>
      </main>
    </div>
  );
};

export const PrivacyPolicy = () => (
  <LegalPage
    title="Privacy Policy"
    intro="This page explains what information Midway uses, why, and the choices you have."
    sections={PRIVACY}
    otherLink={{ to: '/terms', label: 'Read the Terms of Service' }}
  />
);

export const TermsOfService = () => (
  <LegalPage
    title="Terms of Service"
    intro="These terms explain the rules for using Midway. Please read them."
    sections={TERMS}
    otherLink={{ to: '/privacy', label: 'Read the Privacy Policy' }}
  />
);
