const yearEl = document.getElementById('year');
if (yearEl) {
  yearEl.textContent = String(new Date().getFullYear());
}

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* Mobile Navigation */
const menu = document.getElementById('menu');
const links = document.getElementById('links');
if (menu && links) {
  menu.addEventListener('click', () => {
    const isOpen = links.classList.toggle('open');
    menu.setAttribute('aria-expanded', String(isOpen));
  });

  links.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      links.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
    });
  });
}

/* Scroll-Spy Active Navigation */
const navAnchors = Array.from(document.querySelectorAll('.links a[href^="#"]'));
const trackedSections = navAnchors
  .map((a) => document.querySelector(a.getAttribute('href') || ''))
  .filter(Boolean);

if ('IntersectionObserver' in window && trackedSections.length > 0) {
  const spy = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting);
      if (visible.length === 0) return;
      visible.sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      const id = `#${visible[0].target.id}`;
      navAnchors.forEach((a) => {
        a.classList.toggle('is-current', a.getAttribute('href') === id);
      });
    },
    { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.4, 0.7] }
  );
  trackedSections.forEach((sec) => spy.observe(sec));
}

/* Tactile 3D Button Press & Click Ripple */
document.querySelectorAll('.btn-3d').forEach((button) => {
  button.addEventListener('pointerdown', (event) => {
    if (!prefersReducedMotion) {
      button.classList.add('is-pressed');
      const rect = button.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement('span');
      ripple.className = 'click-ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
      button.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    }
  });

  const release = () => button.classList.remove('is-pressed');
  button.addEventListener('pointerup', release);
  button.addEventListener('pointerleave', release);
  button.addEventListener('pointercancel', release);
});

/* Subtle 3D Perspective Tilt on Cards */
if (canHover && !prefersReducedMotion) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    let rafId = 0;
    card.addEventListener('pointermove', (event) => {
      if (card.classList.contains('is-flipped')) return;
      const rect = card.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * 7;
      const ry = (px - 0.5) * 9;

      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        card.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
      });
    });

    card.addEventListener('pointerleave', () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      card.style.transform = '';
    });
  });
}

/* 3D Flippable Skill Cards */
document.querySelectorAll('.skill-card').forEach((card) => {
  card.addEventListener('click', () => {
    const flipped = card.classList.toggle('is-flipped');
    card.setAttribute('aria-expanded', String(flipped));
    if (flipped) {
      card.style.transform = '';
    }
  });
});

/* Experience Filter Buttons */
const filterButtons = document.querySelectorAll('.btn-filter');
const jobCards = document.querySelectorAll('.job-card');

filterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-filter') || 'all';
    filterButtons.forEach((other) => {
      const active = other === btn;
      other.classList.toggle('is-active', active);
      other.setAttribute('aria-pressed', String(active));
    });

    jobCards.forEach((card) => {
      const categories = (card.getAttribute('data-category') || '').split(/\s+/);
      const show = target === 'all' || categories.includes(target);
      card.classList.toggle('is-hidden', !show);
    });
  });
});

/* Toast Helper */
const toast = document.getElementById('toast');
let toastTimer = 0;

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2600);
}

/* Safe Clipboard Copy Helper */
async function copyText(value, successMessage) {
  try {
    await navigator.clipboard.writeText(value);
    showToast(successMessage);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.className = 'sr-copy';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      showToast(successMessage);
      return true;
    } catch {
      showToast('Copy unavailable in this browser');
      return false;
    } finally {
      area.remove();
    }
  }
}

/* Recruiter One-Click Copy Actions */
const copyValues = {
  email: { text: 'koyyanadill@gmail.com', label: 'Email address copied' },
  phone: { text: '+91 79930 19479', label: 'Phone number copied' },
  link: { text: () => window.location.href, label: 'Portfolio link copied' },
  intro: {
    text: () =>
      `Hello, I am Koyyana Dileep Kumar (B.Tech EEE, 2026, 74%) with trainee and internship experience in electrical testing, digital multimeter measurements, preventive maintenance, locomotive controllers, hybrid load banks, and EV systems. Portfolio: ${window.location.href} | Email: koyyanadill@gmail.com | Phone: +91 79930 19479`,
    label: 'Recruiter intro copied',
  },
};

document.querySelectorAll('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-copy');
    const entry = key ? copyValues[key] : null;
    if (!entry) return;
    const value = typeof entry.text === 'function' ? entry.text() : entry.text;
    void copyText(value, entry.label);
  });
});

/* Equipment & Systems Detail Modal (safe textContent rendering) */
const systemData = {
  loadbank: {
    org: 'Refroid Technology Pvt. Ltd. · 11 Sep 2026 – Present',
    title: 'ThermION Hybrid Loadbanks',
    summary:
      'Supported routine electrical testing, wiring inspection, and fault tracing on ThermION Hybrid Loadbanks as an Engineering Trainee.',
    points: [
      'Performed continuity, voltage, and current checks using a digital multimeter.',
      'Checked electrical circuits systematically to help identify potentially defective components.',
      'Inspected internal wiring and components as part of standard quality assurance checks.',
    ],
  },
  loco: {
    org: 'Saitronix Electro Drive Private Limited · 25 Mar 2026 – 09 Sep 2026',
    title: '3-Phase Loco & Fire Detection Equipment',
    summary:
      'Assisted with electrical testing, preventive maintenance, and documentation for Stick Type Master Controllers, 3-Phase Loco Master Controllers, and Fire Detector Equipment.',
    points: [
      'Supported structured electrical testing and component inspection workflows.',
      'Followed established electrical safety procedures during preventive maintenance.',
      'Prepared technical reports and maintained accurate test-related documentation.',
    ],
  },
  ev: {
    org: 'Intellirays Technologies Pvt. Ltd. · May 2025 – Jul 2025',
    title: 'EV Systems & Battery Monitoring',
    summary:
      'Contributed as an Intern to electric vehicle component testing and battery performance analysis, reinforced by Electric Vehicle System certification.',
    points: [
      'Assisted in the development and testing of electric vehicle system components.',
      'Supported battery performance monitoring and measurement logging.',
      'Collected and organized structured data for energy-optimization activities.',
    ],
  },
};

const systemModal = document.getElementById('system-modal');
const systemOrg = document.getElementById('system-modal-org');
const systemTitle = document.getElementById('system-modal-title');
const systemSummary = document.getElementById('system-modal-summary');
const systemPoints = document.getElementById('system-modal-points');
const btnCloseSystem = document.getElementById('btn-close-system');

function closeSystemModal() {
  if (!systemModal) return;
  systemModal.hidden = true;
}

document.querySelectorAll('[data-system]').forEach((card) => {
  card.addEventListener('click', () => {
    const key = card.getAttribute('data-system');
    const info = key ? systemData[key] : null;
    if (!info || !systemModal || !systemOrg || !systemTitle || !systemSummary || !systemPoints) {
      return;
    }
    systemOrg.textContent = info.org;
    systemTitle.textContent = info.title;
    systemSummary.textContent = info.summary;
    systemPoints.replaceChildren();
    info.points.forEach((line) => {
      const li = document.createElement('li');
      li.textContent = line;
      systemPoints.appendChild(li);
    });
    systemModal.hidden = false;
    btnCloseSystem?.focus();
  });
});

btnCloseSystem?.addEventListener('click', closeSystemModal);
systemModal?.addEventListener('click', (event) => {
  if (event.target === systemModal) {
    closeSystemModal();
  }
});

/* Safe Validated Recruiter Inquiry Composer (zero server storage) */
const inquiryForm = document.getElementById('inquiry-form');
const inquiryError = document.getElementById('inquiry-error');
const btnCopyDraft = document.getElementById('btn-copy-draft');

function sanitizeSingleLine(raw, maxLen) {
  return String(raw || '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMultiLine(raw, maxLen) {
  return String(raw || '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

function buildInquiryDraft() {
  if (!inquiryForm) return null;
  const websiteTrap = sanitizeSingleLine(document.getElementById('inq-website')?.value, 40);
  if (websiteTrap.length > 0) {
    return { blocked: true };
  }

  const name = sanitizeSingleLine(document.getElementById('inq-name')?.value, 80);
  const company = sanitizeSingleLine(document.getElementById('inq-company')?.value, 100);
  const email = sanitizeSingleLine(document.getElementById('inq-email')?.value, 120);
  const message = sanitizeMultiLine(document.getElementById('inq-message')?.value, 1200);

  if (name.length < 2) {
    return { error: 'Please enter your name (at least 2 characters).' };
  }
  if (company.length < 2) {
    return { error: 'Please enter your company or organization name.' };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) {
    return { error: 'Please enter a valid work email address.' };
  }
  if (message.length < 10) {
    return { error: 'Please add a short message (at least 10 characters).' };
  }

  const subject = `Electrical Engineering Opportunity - ${company}`;
  const body = [
    `Hello Dileep Kumar,`,
    '',
    message,
    '',
    `Regards,`,
    name,
    company,
    email,
  ].join('\n');

  return { subject, body };
}

inquiryForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const result = buildInquiryDraft();
  if (!result || result.blocked) return;
  if (result.error) {
    if (inquiryError) inquiryError.textContent = result.error;
    return;
  }
  if (inquiryError) inquiryError.textContent = '';

  const mailtoUrl =
    `mailto:koyyanadill@gmail.com?subject=${encodeURIComponent(result.subject)}&body=${encodeURIComponent(result.body)}`;
  const tempLink = document.createElement('a');
  tempLink.href = mailtoUrl;
  document.body.appendChild(tempLink);
  tempLink.click();
  tempLink.remove();
  showToast('Opening email draft in your mail app');
});

btnCopyDraft?.addEventListener('click', () => {
  const result = buildInquiryDraft();
  if (!result || result.blocked) return;
  if (result.error) {
    if (inquiryError) inquiryError.textContent = result.error;
    return;
  }
  if (inquiryError) inquiryError.textContent = '';
  const combined = `To: koyyanadill@gmail.com\nSubject: ${result.subject}\n\n${result.body}`;
  void copyText(combined, 'Formatted inquiry copied');
});

/* Smart Resume Button (Download PDF if hosted, else Print-Ready Preview) */
const resumeModal = document.getElementById('resume-modal');
const btnCloseResume = document.getElementById('btn-close-resume');
const btnPrintResume = document.getElementById('btn-print-resume');

function openResumeModal() {
  if (!resumeModal) return;
  resumeModal.hidden = false;
  btnPrintResume?.focus();
}

function closeResumeModal() {
  if (!resumeModal) return;
  resumeModal.hidden = true;
}

document.querySelectorAll('[data-resume-trigger]').forEach((trigger) => {
  trigger.addEventListener('click', async () => {
    try {
      const res = await fetch('/resume.pdf', { method: 'HEAD' });
      if (res.ok) {
        const a = document.createElement('a');
        a.href = '/resume.pdf';
        a.download = 'Koyyana-Dileep-Kumar-Resume.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Downloading resume PDF');
        return;
      }
    } catch {
      // Fallback to print-ready preview below
    }
    openResumeModal();
  });
});

btnCloseResume?.addEventListener('click', closeResumeModal);
btnPrintResume?.addEventListener('click', () => window.print());

resumeModal?.addEventListener('click', (event) => {
  if (event.target === resumeModal) {
    closeResumeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (resumeModal && !resumeModal.hidden) closeResumeModal();
    if (systemModal && !systemModal.hidden) closeSystemModal();
  }
});
