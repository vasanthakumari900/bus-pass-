(() => {
  'use strict';

  let user = null;
  let pass = null;
  let passes = JSON.parse(localStorage.getItem('ctp_passes') || '[]');
  let transport = 'bus';
  let plan = null;
  let pendingTransport = null;

  const $ = id => document.getElementById(id);
  const prices = { bus: { monthly: 270, unlimited: 1000 }, train: { monthly: 185, '3months': 500 } };
  const names = { monthly: 'Monthly pass', unlimited: 'Unlimited travel', '3months': '3 months pass' };
  const appPageIds = ['dashboardPage', 'bookingPage', 'paymentPage', 'ticketPage', 'myPassesPage', 'trackPage'];

  function toast(message, type = 'success') {
    const container = $('toastContainer');
    if (!container) return;
    const item = document.createElement('div');
    item.className = `toast toast-${type}`;
    item.setAttribute('role', type === 'error' ? 'alert' : 'status');
    item.textContent = message;
    container.appendChild(item);
    window.setTimeout(() => item.remove(), 3500);
  }

  function page(id) {
    document.querySelectorAll('.page').forEach(element => element.classList.remove('active'));
    const nextPage = $(id);
    if (!nextPage) return;
    nextPage.classList.add('active');

    const isAppPage = appPageIds.includes(id) && Boolean(user);
    document.body.classList.toggle('app-view', isAppPage);
    document.body.classList.remove('sidebar-open');
    $('sidebarToggle').setAttribute('aria-label', 'Open navigation');
    $('sidebarToggle').setAttribute('aria-expanded', 'false');
    $('appSidebar').classList.toggle('hidden', !isAppPage);
    $('sidebarToggle').classList.toggle('hidden', !isAppPage);
    $('mainNavbar').classList.toggle('hidden', id === 'loginPage');
    $('appFooter').classList.toggle('hidden', id === 'landingPage' || id === 'loginPage');
    $('userName').textContent = user ? `Welcome, ${user.name}` : '';
    document.querySelectorAll('.auth-only-nav').forEach(element => element.classList.toggle('hidden', !user));
    document.querySelectorAll('.guest-only-nav').forEach(element => element.classList.toggle('hidden', Boolean(user)));
    document.querySelectorAll('.sidebar-link[data-page]').forEach(element => {
      const active = element.dataset.page === id;
      element.classList.toggle('active', active);
      if (active) element.setAttribute('aria-current', 'page');
      else element.removeAttribute('aria-current');
    });

    if (id === 'dashboardPage') updateDashboard();
    window.scrollTo(0, 0);
  }

  function finishAuthentication() {
    const nextTransport = pendingTransport;
    pendingTransport = null;
    if (nextTransport) {
      page('bookingPage');
      window.selectTransport(nextTransport);
      return;
    }
    page('dashboardPage');
  }

  function makeEmptyState(title, message, actionLabel, action) {
    const state = document.createElement('div');
    state.className = 'empty-state';
    const icon = document.createElement('span');
    icon.className = 'empty-state-icon';
    icon.textContent = '▤';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const description = document.createElement('p');
    description.textContent = message;
    state.append(icon, heading, description);
    if (actionLabel && action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button button-primary';
      button.textContent = actionLabel;
      button.addEventListener('click', action);
      state.appendChild(button);
    }
    return state;
  }

  function updateDashboard() {
    if (!$('dashboardApplications')) return;
    const pendingCount = passes.filter(item => item.applicationStatus === 'pending').length;
    $('dashboardApplications').textContent = String(passes.length);
    $('dashboardPending').textContent = String(pendingCount);
    $('dashboardProfileName').textContent = user ? user.name : 'User';
    $('dashboardProfileEmail').textContent = user ? user.email : '—';
    $('dashboardAvatar').textContent = user && user.name ? user.name.trim().charAt(0).toUpperCase() : 'U';
    $('dashboardGreeting').textContent = user ? `Welcome back, ${user.name.split(' ')[0]}` : 'Welcome back';

    const list = $('dashboardApplicationList');
    list.replaceChildren();
    if (!passes.length) {
      list.appendChild(makeEmptyState(
        'Your next journey starts here.',
        'When you submit a demo application, its summary will appear here.',
        'Apply for a pass',
        () => window.navigateTo('bookingPage')
      ));
      return;
    }
    passes.slice(0, 4).forEach(item => {
      const row = document.createElement('div');
      row.className = 'dashboard-application';
      const details = document.createElement('div');
      details.className = 'dashboard-application-main';
      const title = document.createElement('strong');
      title.textContent = `${item.passPlanLabel} · ${item.transportType.toUpperCase()}`;
      const route = document.createElement('span');
      route.textContent = `${item.applicationId} · ${item.boardingPoint} → ${item.destination}`;
      details.append(title, route);
      const status = document.createElement('span');
      status.className = 'application-status';
      status.textContent = item.applicationStatus || 'Pending';
      row.append(details, status);
      row.addEventListener('click', () => {
        renderTicket(item);
        page('ticketPage');
      });
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.setAttribute('aria-label', `View application ${item.applicationId}`);
      row.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          row.click();
        }
      });
      list.appendChild(row);
    });
  }

  window.showLogin = () => {
    $('loginForm').classList.remove('hidden');
    $('signupForm').classList.add('hidden');
    $('loginEmail').focus();
  };

  window.showSignup = () => {
    $('loginForm').classList.add('hidden');
    $('signupForm').classList.remove('hidden');
    $('signupName').focus();
  };

  window.togglePassword = (id, button) => {
    const input = $(id);
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    button.textContent = visible ? 'Hide' : 'Show';
    button.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} password`);
    button.setAttribute('aria-pressed', String(visible));
  };

  window.handleLogin = event => {
    event.preventDefault();
    const email = $('loginEmail').value.trim();
    if (!email || !$('loginPassword').value) return toast('Enter your email and password.', 'error');
    const name = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
    user = { name, email };
    finishAuthentication();
    toast('Demo sign-in successful.');
  };

  window.handleSignup = event => {
    event.preventDefault();
    user = {
      name: $('signupName').value.trim(),
      email: $('signupEmail').value.trim(),
      phone: $('signupPhone').value.trim()
    };
    finishAuthentication();
    toast('Demo account created.');
  };

  window.logout = () => {
    user = null;
    pendingTransport = null;
    page('landingPage');
    toast('You have signed out.');
  };

  window.handleBrandClick = () => page(user ? 'dashboardPage' : 'landingPage');

  window.navigateTo = id => {
    if (id === 'loginPage') {
      page('loginPage');
      window.showLogin();
      return;
    }
    if (['dashboardPage', 'bookingPage', 'myPassesPage'].includes(id) && !user) {
      page('loginPage');
      window.showLogin();
      toast('Sign in to continue to your applications.', 'info');
      return;
    }
    page(id);
    if (id === 'myPassesPage') window.loadMyPasses();
  };

  window.startApplication = (preferredTransport = 'bus') => {
    if (!user) {
      pendingTransport = preferredTransport;
      page('loginPage');
      window.showLogin();
      toast('Sign in to start your application.', 'info');
      return;
    }
    page('bookingPage');
    window.selectTransport(preferredTransport);
  };

  window.scrollToSection = id => {
    const section = $(id);
    if (section) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    page('landingPage');
    window.setTimeout(() => $(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  window.toggleSidebar = forceOpen => {
    const mobile = window.matchMedia('(max-width: 900px)').matches;
    if (mobile) {
      const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !document.body.classList.contains('sidebar-open');
      document.body.classList.toggle('sidebar-open', shouldOpen);
      $('sidebarToggle').setAttribute('aria-label', shouldOpen ? 'Close navigation' : 'Open navigation');
      $('sidebarToggle').setAttribute('aria-expanded', String(shouldOpen));
      return;
    }
    if (typeof forceOpen === 'boolean') return;
    document.body.classList.toggle('sidebar-collapsed');
    const collapsed = document.body.classList.contains('sidebar-collapsed');
    const collapseButton = document.querySelector('.sidebar-collapse');
    collapseButton.setAttribute('aria-label', collapsed ? 'Expand navigation' : 'Collapse navigation');
    collapseButton.setAttribute('title', collapsed ? 'Expand navigation' : 'Collapse navigation');
  };

  window.goBack = id => page(id);

  window.selectTransport = type => {
    transport = type;
    plan = null;
    $('busBtn').classList.toggle('active', type === 'bus');
    $('trainBtn').classList.toggle('active', type === 'train');
    $('busBtn').setAttribute('aria-pressed', String(type === 'bus'));
    $('trainBtn').setAttribute('aria-pressed', String(type === 'train'));
    document.querySelectorAll('.bus-option').forEach(element => {
      element.classList.toggle('hidden', type !== 'bus');
      element.setAttribute('aria-pressed', 'false');
    });
    document.querySelectorAll('.train-option').forEach(element => {
      element.classList.toggle('hidden', type !== 'train');
      element.setAttribute('aria-pressed', 'false');
    });
    const stops = type === 'bus'
      ? { boarding: ['Chennai Central', 'Broadway', 'Tambaram'], destination: ['Koyambedu', 'Anna Nagar', 'Avadi'] }
      : { boarding: ['Chennai Beach', 'Chennai Central', 'Egmore'], destination: ['Tiruvallur', 'Arakkonam Junction', 'Tiruttani'] };
    $('boardingPoint').innerHTML = '<option value="" disabled selected>Select boarding point</option>' + stops.boarding.map(stop => `<option value="${stop}">${stop}</option>`).join('');
    $('destination').innerHTML = '<option value="" disabled selected>Select destination</option>' + stops.destination.map(stop => `<option value="${stop}">${stop}</option>`).join('');
  };

  document.querySelectorAll('.pass-option').forEach(element => {
    element.addEventListener('click', () => {
      document.querySelectorAll('.pass-option').forEach(option => {
        option.classList.remove('selected');
        option.setAttribute('aria-pressed', 'false');
      });
      element.classList.add('selected');
      element.setAttribute('aria-pressed', 'true');
      plan = element.dataset.type;
    });
  });

  window.formatAadhar = element => {
    const digits = element.value.replace(/\D/g, '').slice(0, 12);
    element.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  window.proceedToPayment = event => {
    event.preventDefault();
    if (!user) {
      page('loginPage');
      return;
    }
    if (!plan) return toast('Choose a pass type to continue.', 'warning');
    const digits = $('passengerAadhar').value.replace(/\D/g, '');
    if (digits.length !== 12) return toast('Enter a valid 12-digit Aadhaar number.', 'error');
    const amount = prices[transport][plan];
    const now = new Date();
    pass = {
      applicationId: `BP-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      passengerName: $('passengerName').value.trim(),
      age: $('passengerAge').value,
      gender: $('passengerGender').value,
      aadhaarMasked: `XXXX XXXX ${digits.slice(-4)}`,
      mobile: $('passengerMobile').value,
      transportType: transport,
      passPlanLabel: names[plan],
      passPlan: plan,
      boardingPoint: $('boardingPoint').value,
      destination: $('destination').value,
      amount,
      applicationStatus: 'pending',
      paymentStatus: 'pending',
      createdAt: now.toISOString(),
      validFrom: now.toISOString(),
      validUntil: new Date(now.getTime() + (plan === '3months' ? 90 : 30) * 86400000).toISOString()
    };
    const values = {
      summaryAppId: pass.applicationId,
      summaryPassType: pass.passPlanLabel,
      summaryRoute: `${pass.boardingPoint} → ${pass.destination}`,
      summaryPassenger: pass.passengerName,
      summaryMobile: pass.mobile,
      summaryAadhar: pass.aadhaarMasked,
      summaryAmount: `₹${amount}`,
      qrPassType: pass.passPlanLabel,
      qrAmount: `₹${amount}`,
      qrSectionTitle: 'Ready to submit your application?',
      qrInstruction: 'This sample application will be saved in this browser. No payment will be processed.',
      qrCode: pass.applicationId
    };
    Object.entries(values).forEach(([id, value]) => { $(id).textContent = value; });
    $('demoModeBanner').innerHTML = '<strong>DEMO MODE — No payment gateway connected</strong><p>This is a sample checkout flow. No real payment will be taken and no official travel pass will be issued.</p>';
    $('otpSection').classList.add('hidden');
    $('qrSection').classList.remove('hidden');
    page('paymentPage');
  };

  window.selectPayment = (method, element) => {
    document.querySelectorAll('.payment-option').forEach(option => {
      option.classList.remove('selected');
      option.setAttribute('aria-pressed', 'false');
    });
    element.classList.add('selected');
    element.setAttribute('aria-pressed', 'true');
  };

  window.verifyOTP = () => toast('OTP is disabled in demo mode. Submit the sample application instead.', 'info');
  window.resendOTP = () => toast('OTP is disabled in demo mode.', 'info');

  window.confirmPayment = () => {
    if (!pass) {
      toast('Start an application before submitting.', 'error');
      return;
    }
    passes.unshift(pass);
    localStorage.setItem('ctp_passes', JSON.stringify(passes));
    renderTicket(pass);
    page('ticketPage');
    toast('Demo application saved in this browser.');
  };

  function renderTicket(item) {
    pass = item;
    const values = {
      ticketId: item.applicationId,
      ticketName: item.passengerName,
      ticketAgeGender: `${item.age} / ${item.gender}`,
      ticketAadhar: item.aadhaarMasked,
      ticketMobile: item.mobile,
      ticketPassType: item.passPlanLabel,
      ticketTransport: item.transportType.toUpperCase(),
      ticketFrom: item.boardingPoint,
      ticketTo: item.destination,
      ticketValidFrom: new Date(item.validFrom).toLocaleDateString('en-IN'),
      ticketValidUntil: new Date(item.validUntil).toLocaleDateString('en-IN'),
      ticketAmount: `₹${item.amount}`,
      ticketAmountLabel: 'Amount due · pending',
      ticketAppStatusBadge: 'Status: Pending',
      ticketPayStatusBadge: 'Payment: Pending',
      ticketDate: new Date(item.createdAt).toLocaleString('en-IN'),
      ticketQR: item.applicationId
    };
    Object.entries(values).forEach(([id, value]) => {
      if ($(id)) $(id).textContent = value;
    });
    $('ticketIcon').textContent = item.transportType === 'bus' ? 'B' : 'T';
    $('ticketHeading').textContent = 'Application submitted';
    $('ticketSubheading').textContent = 'Your sample application is saved in this browser.';
    $('ticketValidityNotice').textContent = 'DEMO ONLY — no official pass or payment confirmation.';
  }

  window.loadMyPasses = () => {
    const list = $('myPassesList');
    $('passesCount').textContent = `${passes.length} ${passes.length === 1 ? 'application' : 'applications'}`;
    list.replaceChildren();
    if (!passes.length) {
      list.appendChild(makeEmptyState(
        'No applications yet',
        'Your submitted demo application summaries will show up here.',
        'Apply for a pass',
        () => window.navigateTo('bookingPage')
      ));
      return;
    }

    passes.forEach(item => {
      const card = document.createElement('article');
      card.className = 'pass-history-card';
      const top = document.createElement('div');
      top.className = 'pass-card-top';
      const title = document.createElement('div');
      title.className = 'pass-card-title';
      const icon = document.createElement('span');
      icon.className = 'pass-card-icon';
      icon.textContent = item.transportType === 'bus' ? 'B' : 'T';
      const titleText = document.createElement('div');
      const heading = document.createElement('h3');
      heading.textContent = `${item.passPlanLabel} · ${item.transportType.toUpperCase()}`;
      const applicationId = document.createElement('span');
      applicationId.className = 'pass-card-id';
      applicationId.textContent = item.applicationId;
      titleText.append(heading, applicationId);
      title.append(icon, titleText);
      const badges = document.createElement('div');
      badges.className = 'pass-card-badges';
      const status = document.createElement('span');
      status.className = 'status-pill status-pending';
      status.textContent = 'Pending · Demo';
      badges.appendChild(status);
      top.append(title, badges);

      const details = document.createElement('div');
      details.className = 'pass-card-details';
      [
        ['Passenger', item.passengerName],
        ['Route', `${item.boardingPoint} → ${item.destination}`],
        ['Sample amount', `₹${item.amount}`]
      ].forEach(([label, value]) => {
        const detail = document.createElement('div');
        detail.className = 'pass-detail-item';
        const labelElement = document.createElement('span');
        labelElement.className = 'pass-detail-label';
        labelElement.textContent = label;
        const valueElement = document.createElement('strong');
        valueElement.className = 'pass-detail-value';
        valueElement.textContent = value;
        detail.append(labelElement, valueElement);
        details.appendChild(detail);
      });

      const actions = document.createElement('div');
      actions.className = 'pass-card-actions';
      const viewButton = document.createElement('button');
      viewButton.type = 'button';
      viewButton.className = 'btn-card-action';
      viewButton.textContent = 'View application summary';
      viewButton.addEventListener('click', () => {
        renderTicket(item);
        page('ticketPage');
      });
      actions.appendChild(viewButton);
      card.append(top, details, actions);
      list.appendChild(card);
    });
  };

  window.handleTrackApplication = event => {
    event.preventDefault();
    const id = $('trackApplicationId').value.trim().toUpperCase();
    const item = passes.find(application => application.applicationId === id);
    const container = $('trackResultContainer');
    container.classList.remove('hidden');
    container.replaceChildren();

    if (!item) {
      const empty = document.createElement('div');
      empty.className = 'track-result-card track-result-empty';
      empty.textContent = 'No sample application found. Create an application in this browser first.';
      container.appendChild(empty);
      return;
    }

    const card = document.createElement('div');
    card.className = 'track-result-card';
    const heading = document.createElement('h3');
    heading.textContent = item.applicationId;
    const details = document.createElement('div');
    details.className = 'track-result-details';
    [
      ['Passenger', item.passengerName],
      ['Transport', item.transportType.toUpperCase()],
      ['Pass type', item.passPlanLabel],
      ['Route', `${item.boardingPoint} → ${item.destination}`],
      ['Application status', 'Pending · Demo'],
      ['Payment status', 'Pending · Demo']
    ].forEach(([label, value]) => {
      const detail = document.createElement('div');
      detail.className = 'track-result-item';
      const labelElement = document.createElement('span');
      labelElement.textContent = label;
      const valueElement = document.createElement('strong');
      valueElement.textContent = value;
      detail.append(labelElement, valueElement);
      details.appendChild(detail);
    });
    const note = document.createElement('p');
    note.className = 'track-result-message';
    note.textContent = 'This is a locally saved sample record; it is not connected to a live transit service.';
    card.append(heading, details, note);
    container.appendChild(card);
  };

  window.downloadTicket = () => {
    if (!pass) return;
    const text = `CHENNAI TRANSIT PASS - DEMO SUMMARY\nApplication ID: ${pass.applicationId}\nPassenger: ${pass.passengerName}\nTransport: ${pass.transportType}\nPass: ${pass.passPlanLabel}\nRoute: ${pass.boardingPoint} to ${pass.destination}\nAmount: Rs.${pass.amount}\nStatus: Pending (Demo only - not valid for travel)`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${pass.applicationId}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  window.bookAnother = () => {
    $('bookingForm').reset();
    document.querySelectorAll('.pass-option').forEach(element => {
      element.classList.remove('selected');
      element.setAttribute('aria-pressed', 'false');
    });
    plan = null;
    page('bookingPage');
  };

  window.selectTransport('bus');
  page('landingPage');
})();
