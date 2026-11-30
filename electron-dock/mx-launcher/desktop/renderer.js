import * as THREE from './node_modules/three/build/three.module.js';
import { createServiceOperations } from './service-operations.js';
import { createIdentityApplications } from './identity-applications.js';
import { installNeonSelects } from './ui-design/select.js';
import { createAdminSessionUi, adminAccessPresentation } from './admin-session.js';
import { createRegistrationUi } from './registration.js';

installNeonSelects(document);

const SSH_READONLY_PROBE_FEATURE_KEY = 'site-slot.ssh-readonly-probe.execute';
const LOCAL_SERVER_BASE_URL = 'http://127.0.0.1:18090';
const MX_H2I_PRODUCT_ID = 'mx-h2i';
const APP_CENTER_PRODUCT_ID = 'appcenter';
const MX_INSIGHT_HUB_APP_ID = 'mx-insight-hub';
const LAUNCHER_FOUNDATION_PRODUCT_ID = 'launcher';
const MX_INTERNAL_DNS_IP = '10.88.88.88';
const MX_DOMESTIC_RELAY_IP = '10.88.0.1';
const MX_LOCAL_EDGE_DNS = '127.0.0.1:2053';
const MX_DEFAULT_APP_DNS_ZONE = 'mxinfo-inc.cn';
const MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST = 'h2i.minsight-ai.com';
const INTERNAL_PEER_STATUS_AUTO_REFRESH_MS = 30000;
const MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE = 48;
const MX_H2I_LEASE_PAGE_SIZE = 100;
const LAUNCHER_NETWORK_LEASE_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const LAUNCHER_NETWORK_ALL_PRODUCTS = 'all';

function isLocalStaticAdminBaseUrl(value) {
  try {
    const url = new URL(value);
    return (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1')
      && url.port === '18110';
  } catch {
    return false;
  }
}

function normalizeServerBaseValue(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  return isLocalStaticAdminBaseUrl(raw) ? LOCAL_SERVER_BASE_URL : raw;
}

function defaultServerBaseUrl() {
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const host = window.location.hostname;
    const port = window.location.port;
    const isLocalStaticAdmin = (host === '127.0.0.1' || host === 'localhost' || host === '::1')
      && port === '18110'
      && !window.location.pathname.startsWith('/admin');
    if (isLocalStaticAdmin) return LOCAL_SERVER_BASE_URL;
    return window.location.origin;
  }
  return LOCAL_SERVER_BASE_URL;
}

const api = window.mxLauncher || {
  getConfig: async () => ({
    serverBaseUrl: defaultServerBaseUrl(),
    productConfigs: { hdi: { defaultMode: 'visitor' } }
  }),
  saveConfig: async (input) => input,
  getProducts: async () => [{
    id: 'hdi',
    status: 'not-installed'
  }],
  getStatus: async () => ({
    connectionState: 'idle',
    service: { installed: false }
  }),
  launchProduct: async () => ({
    ok: false,
    error: 'MX privileged service is not installed yet.'
  }),
  openAdmin: async (serverBaseUrl) => {
    window.open(`${serverBaseUrl || defaultServerBaseUrl()}/admin/`, '_blank');
    return true;
  }
};

const defaultRelayEnrollmentDeviceId = `desktop-admin-${Date.now().toString(36)}`;
let internalPeerAutoRefreshTimer = null;
const launcherProductUserAccessRequests = new Map();
const initialLauncherNetworkServerIdentity = launcherNetworkServerIdentity(defaultServerBaseUrl());

const state = {
  activeView: 'workbench',
  activeAppNode: MX_H2I_PRODUCT_ID,
  mxH2iSurface: 'dashboard',
  appNavCollapsed: true,
  workbenchCatalogLoadedAt: null,
  appCenterApps: [],
  appCenterAppsError: null,
  insightHubOverview: null,
  insightHubOverviewError: null,
  insightHubOverviewBusy: false,
  appOnboardingTemplates: [],
  appOnboardingTemplatesError: null,
  launcherServiceVipSmokes: [],
  launcherServiceVipSmokesError: null,
  launcherServiceVipCidrSyncBusy: null,
  launcherServiceVipReconcileBusy: null,
  launcherServiceVipCidrSyncFeedback: null,
  launcherServiceVipSetupHint: null,
  appCatalogFilter: '',
  appCatalogModeFilter: 'all',
  appCatalogEditor: null,
  appCatalogBusy: false,
  appCatalogFeedback: null,
  sidebarCollapsed: false,
  inspectorCollapsed: false,
  adminNavCollapsed: {
    operations: true,
    members: true,
    releases: true,
    settings: true,
    evidence: true
  },
  hoverAdminMenu: null,
  adminMenu: 'operations',
  adminSection: 'dashboard',
  adminSubsection: 'overview',
  deploymentKind: 'oversea',
  selectedSiteId: null,
  dashboard: null,
  selectedPlanId: null,
  currentActions: [],
  selectedAction: null,
  selectedActionBody: null,
  internalPeer: {
    busy: false,
    materializeBusy: false,
    statusBusy: false,
    applyBusy: false,
    hostRunnerEnsureBusy: false,
    syncBusy: false,
    directModeBusy: false,
    directEnabledOverride: null,
    feedback: null,
    result: null,
    runtimeStatus: null,
    applyResult: null,
    keySyncResult: null,
    lastStatusAttemptAt: 0
  },
  awxActionDraft: {
    providerId: '',
    token: '',
    timeoutSeconds: '',
    waitForCompletion: true
  },
  preferredActionFocus: null,
  domesticPeerDraft: {
    productId: MX_H2I_PRODUCT_ID,
    productSecondOctet: '89',
    leaseId: '',
    peerRole: 'guest',
    leaseIp: '',
    publicKey: ''
  },
  actionBusy: false,
  actionFeedback: null,
  setupRun: {
    active: false,
    status: 'idle',
    message: '',
    steps: []
  },
  currentPipeline: null,
  overseaOverview: null,
  overseaOverviewError: null,
  overseaShowArchived: false,
  overseaEnsureBusy: false,
  overseaEnsureFeedback: null,
  overseaRecoveryBusy: false,
  overseaRecovery: null,
  overseaArchiveBusy: false,
  overseaDefaultSiteBusy: false,
  overseaDefaultSiteFeedback: null,
  overseaRollout: null,
  overseaMigration: null,
  overseaTerminalBusy: false,
  overseaTerminalCommand: '',
  overseaTerminalResult: null,
  siteDraft: null,
  mihomoReachability: null,
  mihomoReachabilitySiteId: null,
  mihomoReachabilityError: null,
  selectedTimelineEntryId: null,
  pendingEvidenceFocus: null,
  sshProfiles: [],
  selectedSshProfileId: null,
  sshProfileBusy: false,
  sshHostKeyBusy: false,
  sshBootstrapBusy: false,
  sshPlanBusy: false,
  sshShadowBusy: false,
  sshReadinessBusy: false,
  sshPolicyBusy: false,
  sshProfileBootstrap: null,
  sshProfileShadowSetup: null,
  sshProfileReadiness: null,
  sshRuntimePolicy: null,
  sshProfileFeedback: null,
  userCenter: {
    users: [],
    roles: [],
    overseaEntitlements: [],
    systemSubscriptions: null,
    systemSubscriptionBusy: false,
    systemSubscriptionFeedback: null,
    systemSubscriptionSecrets: {},
    systemSubscriptionSecretGeneration: 0,
    filter: {
      search: '',
      roleId: 'all',
      status: 'all'
    },
    drawer: null,
    defaultOverseaOnCreate: true,
    importBusy: false,
    importFeedback: null,
    selectedOverseaUserId: null,
    overseaFeedback: null,
    overseaBusy: false,
    overseaSyncBusy: false,
    overseaLinkBusy: false,
    overseaLinkLoading: false,
    overseaLinkRequestGeneration: 0,
    overseaLink: null,
    feedback: null,
    busy: false
  },
  sdkGateway: {
    manifest: null,
    error: null
  },
  releaseCenter: {
    filter: {
      search: '',
      channel: 'all',
      status: 'all',
      artifactKind: 'all'
    },
    drawer: null,
    feedback: null,
    busy: false
  },
  dnsCenter: {
    policies: [],
    policy: null,
    policyError: null,
    routes: [],
    routesError: null,
    filter: {
      search: '',
      status: 'all'
    },
    drawer: null,
    feedback: null,
    busy: false,
    zoneBusy: false,
    corednsBusy: false,
    corednsApplyBusy: false,
    gatewayBusy: false,
    gatewayApplyBusy: false,
    gatewayConfigBusy: false,
    gatewayRuntimeConfig: null,
    gatewayRuntimeError: null,
    gatewayBackend: 'k8s',
    evalBusy: false,
    zoneSnapshot: null,
    corednsResult: null,
    gatewayResult: null,
    evaluateDomain: 'gateway.internal.mx',
    evaluateResult: null
  },
  relayEnrollment: {
    result: null,
    feedback: null,
    busy: false,
    draft: {
      productId: MX_H2I_PRODUCT_ID,
      productSecondOctet: '89',
      mode: 'standalone',
      identityKind: 'anonymous',
      siteId: 'domestic-main',
      installId: defaultRelayEnrollmentDeviceId,
      deviceId: defaultRelayEnrollmentDeviceId,
      userId: '',
      deviceLabel: 'Desktop Admin',
      publicKey: ''
    }
  },
  domesticRuntime: {
    configs: [],
    selectedSiteId: 'domestic-main',
    feedback: null,
    busy: false,
    applyBusy: false,
    applyResult: null,
    error: null
  },
  secretCenter: {
    providers: [],
    references: [],
    runtimeBindings: [],
    error: null,
    feedback: null,
    busy: false
  },
  awxProviders: [],
  selectedAwxProviderId: null,
  launcherProducts: [],
  launcherProductsError: null,
  launcherLeases: [],
  launcherLeasesError: null,
  launcherNetworkProductFilter: LAUNCHER_NETWORK_ALL_PRODUCTS,
  launcherNetworkServerBase: initialLauncherNetworkServerIdentity.base,
  launcherNetworkServerOrigin: initialLauncherNetworkServerIdentity.origin,
  launcherNetworkRequestGeneration: 0,
  launcherProductUserAccessByProduct: {},
  launcherProductUserAccessErrors: {},
  mxH2iProductUserAccess: null,
  mxH2iProductUserAccessError: null,
  mxH2iLeaseFilter: {
    query: '',
    identity: 'all',
    app: 'all',
    page: 1
  },
  mxH2iLeaseDrawer: null,
  mxH2iTopologyView: {
    query: '',
    identity: 'all',
    page: 1,
    labelsVisible: true,
    selectedLeaseKey: null,
    selectedNodeId: null
  },
  mxH2iTopologyActivity: {
    leaseId: null,
    loading: false,
    error: null,
    activity: [],
    requestSequence: 0
  },
  mxH2iTopologyRuntimeObservation: {
    leaseId: null,
    productId: null,
    loading: false,
    error: null,
    samples: [],
    requestSequence: 0
  },
  mxH2iTopologyTrafficHistory: {
    leaseId: null,
    productId: null,
    loading: false,
    error: null,
    history: null,
    requestSequence: 0
  },
  anonymousPolicyBusyProductId: null,
  anonymousPolicyFeedback: null,
  mxH2iAnonymousQuickConfirmation: null,
  mxH2iTopology: null,
  mxH2iTopologyQueryTimer: null,
  awxRuntimePolicies: [],
  awxRuntimePolicyBusy: false,
  awxRuntimePolicyFeedback: null,
  awxProviderBusy: false,
  awxProviderCheckBusy: false,
  awxProviderCheck: null,
  awxProviderFeedback: null,
  topology: null
};

let setupMonitorToken = 0;
let opsTokenBinding = null;
let verifiedOpsBinding = null;
const adminSession = createAdminSessionUi({
  serverBase: () => normalizedServerBase(),
  allowRemoteOps: Boolean(window.mxLauncher) || defaultServerBaseUrl() !== window.location.origin,
  onChange: () => {
    renderLoginGate();
    renderWorkbench();
    const error = currentAdminAccessError();
    if (error) {
      const access = adminAccessPresentation(error);
      setConnection(access.health === 'failed' ? 'error' : 'idle', access.connection, access.title);
    }
  }
});

function managementSignedIn() {
  const entry = adminSession.entry();
  return Boolean((entry?.authenticated && entry.canManage && !entry.unavailable)
    || (adminSession.allowsOpsLogin() && verifiedOpsBinding && verifiedOpsBinding === opsTokenBinding));
}

function renderLoginGate() {
  const gate = document.getElementById('login-gate');
  if (!gate) return;
  const allowed = managementSignedIn(), entry = adminSession.entry();
  const allowsOpsLogin = adminSession.allowsOpsLogin();
  document.body.classList.toggle('is-locked', !allowed);
  document.querySelector('.shell').inert = !allowed;
  gate.hidden = allowed;
  const unavailable = Boolean(entry?.unavailable);
  const denied = Boolean(entry?.authenticated && !entry.bindingRequired && !entry.canManage);
  const account = entry?.authenticated ? entry.user : null;
  const login = document.getElementById('gate-login');
  login.disabled = !entry || (!entry.enabled && !unavailable);
  login.textContent = unavailable ? '重试连接' : entry?.bindingRequired ? '关联已有账号' : denied ? '切换账号' : entry?.errorMessage ? '重新登录' : '登录';
  document.getElementById('gate-title').textContent = unavailable ? '暂时无法连接账号服务' : entry?.bindingRequired ? '关联已有账号'
    : denied ? '尚未开通 Launcher 管理权限' : entry?.errorMessage ? '登录未完成' : '登录管理工作台';
  document.getElementById('gate-account').hidden = !account;
  document.getElementById('gate-account-name').textContent = account?.displayName || account?.account || 'MX 账号';
  document.getElementById('gate-account-login').textContent = account?.account ? `@${account.account}` : '';
  document.getElementById('gate-avatar').textContent = Array.from(account?.displayName || account?.account || 'M')[0].toLocaleUpperCase();
  const status = document.getElementById('gate-status');
  status.classList.toggle('login-reason', denied);
  status.textContent = unavailable ? entry.errorMessage || '暂时无法确认你的登录状态，请稍后重试。'
    : entry?.bindingRequired ? '已完成统一登录，请关联已有的 Launcher 账号。'
      : denied ? '当前账号没有 MX Launcher 管理工作台的访问权限。请联系管理员授权，或切换有权限的账号。'
        : entry?.errorMessage || (entry?.enabled ? '使用你的 MX 账号，进入管理工作台。' : entry
          ? `统一登录暂未启用。${allowsOpsLogin ? '可使用下方管理员入口。' : '请联系管理员。'}` : '正在确认登录状态…');
  document.getElementById('gate-switch').hidden = denied || unavailable || !entry?.enabled;
  document.getElementById('gate-refresh').hidden = !denied;
  document.getElementById('gate-signout').hidden = !entry?.authenticated;
  document.getElementById('gate-token-login').hidden = !allowsOpsLogin;
  document.getElementById('connection-settings').hidden = !allowsOpsLogin;
  document.getElementById('gate-server').value = serverInput.value || defaultServerBaseUrl();
  document.getElementById('ops-session-logout').hidden = !allowsOpsLogin || !verifiedOpsBinding;
  renderWorkspaceTopbar();
}

function renderWorkspaceTopbar() {
  const entry = adminSession.entry();
  const tokenSession = (adminSession.allowsOpsLogin() && Boolean(verifiedOpsBinding)) || entry?.authMethod === 'ops-token';
  const name = tokenSession ? 'Internal Ops Token' : entry?.user?.displayName || '账号与连接';
  const trigger = document.getElementById('account-menu-name');
  trigger.textContent = name;
  trigger.title = name;
  document.getElementById('account-avatar').textContent = tokenSession ? 'OP' : Array.from(name)[0].toLocaleUpperCase();
  document.getElementById('workspace-current').textContent = state.activeView === 'admin'
    ? (state.adminSection === 'foundations' ? internalSubsectionMeta[state.adminSubsection]?.title : null) || workspaceGroupMeta[activeAdminWorkspaceGroup()].heading
    : state.activeView === 'app-center' ? document.getElementById('app-center-heading').textContent : '工作台';
  if (document.body.classList.contains('is-locked')) {
    document.getElementById('account-menu').open = false;
    closeMobileNavigation(false);
  }
}

function closeMobileNavigation(restoreFocus = true) {
  const wasOpen = document.body.classList.contains('is-mobile-nav-open');
  document.body.classList.remove('is-mobile-nav-open');
  document.querySelector('.workspace').inert = false;
  document.getElementById('sidebar-backdrop').hidden = true;
  if (window.matchMedia('(max-width: 900px)').matches) {
    document.getElementById('sidebar-collapse').setAttribute('aria-expanded', 'false');
  }
  if (wasOpen && restoreFocus) document.getElementById('sidebar-collapse').focus();
}

function requireManagementLogin() {
  if (!managementSignedIn()) throw Object.assign(new Error('请先登录管理工作台。'), { code: 'session_required', status: 401 });
}

function currentAdminAccessError() {
  try { return adminSession.accessError(hasAdminOpsToken(new URL(`${normalizedServerBase()}/`))); }
  catch { return null; }
}

function hasAdminOpsToken(target) {
  // Some legacy reads do not require a token header, but still belong to the
  // explicitly selected emergency connection rather than the personal BFF.
  return Boolean(opsTokenForRequest(new URL('/internal/v1/user-center/roles', target), 'GET'));
}
const registrationUi = createRegistrationUi({ request: fetchJson, reauthenticate: () => document.getElementById('admin-account-login').click() });

const overseaTerminalTemplates = {
  inspect: [
    'set -eu',
    '. /etc/os-release 2>/dev/null || true',
    'echo "mx-oversea-inspect"',
    'echo "os=${ID:-unknown} version=${VERSION_ID:-unknown}"',
    'uname -a',
    'id',
    'pwd',
    'df -h /',
    'if command -v docker >/dev/null 2>&1; then docker version --format "{{.Server.Version}}" 2>/dev/null || docker version; else echo "docker: missing"; fi',
    'if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then docker compose version; else echo "docker compose: missing"; fi'
  ].join('; '),
  installDocker: [
    'set -eu',
    'printf "mx-docker-bootstrap\\n"',
    '. /etc/os-release 2>/dev/null || true',
    'echo "os=${ID:-unknown} version=${VERSION_ID:-unknown}"',
    'if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then echo "docker: present"; else if command -v apt-get >/dev/null 2>&1; then export DEBIAN_FRONTEND=noninteractive; apt-get update; apt-get install -y ca-certificates curl gnupg lsb-release; curl -fsSL https://get.docker.com | sh; elif command -v dnf >/dev/null 2>&1; then dnf install -y ca-certificates curl; curl -fsSL https://get.docker.com | sh; elif command -v yum >/dev/null 2>&1; then yum install -y ca-certificates curl; curl -fsSL https://get.docker.com | sh; elif command -v apk >/dev/null 2>&1; then apk add --no-cache docker docker-cli-compose; elif command -v zypper >/dev/null 2>&1; then zypper --non-interactive install docker docker-compose || curl -fsSL https://get.docker.com | sh; else curl -fsSL https://get.docker.com | sh; fi; fi',
    'if command -v systemctl >/dev/null 2>&1; then systemctl enable --now docker || true; elif command -v service >/dev/null 2>&1; then service docker start || true; elif command -v rc-update >/dev/null 2>&1; then rc-update add docker default || true; service docker start || true; fi',
    'docker version',
    'docker compose version || docker-compose version'
  ].join('; '),
  stackStatus: [
    'set -u',
    'echo "mx-oversea-docker-hysteria2-status"',
    'cd /opt/mx/current/hysteria2-access-stack 2>/dev/null || cd /opt/mx/releases/oversea-access-stack 2>/dev/null || { echo "access stack missing; run Install / Sync before Stack Status"; exit 0; }',
    'if grep -q "docker-status" ./manage.sh; then ./manage.sh docker-status --soft || true; else echo "legacy access stack artifact; run Install / Sync before Stack Status"; ./manage.sh status || true; fi'
  ].join('; ')
};

const adminMenuMeta = {
  operations: {
    heading: 'I-HDO',
    kicker: 'Operations',
    title: 'H/D/I/O',
    defaultSection: 'dashboard',
    defaultSubsection: 'overview'
  },
  internal: {
    heading: 'Internal 基础系统',
    kicker: 'Internal',
    title: 'Truth / control plane',
    defaultSection: 'foundations',
    defaultSubsection: 'overview'
  },
  evidence: {
    heading: 'Evidence History',
    kicker: 'Evidence',
    title: 'Trace / log / gate',
    defaultSection: 'evidence',
    defaultSubsection: 'overview'
  }
};

// Navigation groups are presentation only; existing admin routes and API ownership stay unchanged.
const workspaceGroupMeta = {
  members: { heading: '成员与访问', kicker: 'Access', title: '用户、角色与权限' },
  releases: { heading: '发布与交付', kicker: 'Delivery', title: '版本、灰度与门禁' },
  operations: { heading: '运行与维护', kicker: 'Operations', title: '站点与运行状态' },
  evidence: { heading: '日志与记录', kicker: 'Evidence', title: '执行与审计证据' },
  settings: { heading: '平台设置', kicker: 'Settings', title: 'Internal 配置与接入' }
};

const workspaceShortcuts = [
  { id: 'users', title: '用户与账号', description: '查找成员，管理账号与应用访问。', keywords: 'user center 人员 开户', nav: { menu: 'internal', section: 'foundations', subsection: 'user-center' } },
  { id: 'permissions', title: '角色与权限', description: '查看角色、授权范围与操作边界。', keywords: 'rbac access 授权', nav: { menu: 'internal', section: 'foundations', subsection: 'rbac' } },
  { id: 'network', title: '网络与设备', description: '按产品查看连接、租约与准入策略。', keywords: 'vpn launcher network 设备 h2i luopan 内网', appNode: MX_H2I_PRODUCT_ID, appSurface: 'dashboard' },
  { id: 'releases', title: '版本与灰度', description: '管理制品、发布说明和更新渠道。', keywords: 'release 发版 发布 回滚', nav: { menu: 'internal', section: 'foundations', subsection: 'release' } },
  { id: 'operations', title: '服务与部署', description: '管理 Launcher、Hub、Embedding 与 OCR。', keywords: 'operations 运维 服务器 部署 向量 识别', nav: { menu: 'operations', section: 'services', subsection: 'services' } },
  { id: 'evidence', title: '日志与记录', description: '追踪执行结果、审计和回滚证据。', keywords: 'evidence logs audit 日志', nav: { menu: 'evidence', section: 'evidence', subsection: 'overview' } }
];

const pendingWorkspaceCenters = [
  { title: 'MX Rig', description: '测试任务、Runner 与执行证据', keywords: '测试 test' },
  { title: 'MX Pay', description: '支付订单、事件与对账', keywords: '支付 财务 账单' },
  { title: 'MX Static', description: '静态文件与存储服务', keywords: '文件 nas 存储' },
  { title: 'Night-All', description: '既有数据接口与迁移进度', keywords: '数据 迁移' }
];

function workspaceGroupForAdminNav(nav = {}) {
  if (nav.menu === 'evidence') return nav.subsection === 'release-gate' ? 'releases' : 'evidence';
  if (nav.menu === 'internal') {
    if (['user-center', 'rbac'].includes(nav.subsection)) return 'members';
    if (['release', 'e2e-gate'].includes(nav.subsection)) return 'releases';
    if (['observability', 'admin-runner'].includes(nav.subsection)) return 'operations';
    return 'settings';
  }
  return 'operations';
}

function activeAdminWorkspaceGroup() {
  return workspaceGroupForAdminNav({ menu: state.adminMenu, subsection: state.adminSubsection });
}

function renderWorkbench() {
  if (!workbenchContent) return;
  const query = String(workbenchSearch?.value || '').trim().toLocaleLowerCase();
  const matches = (...values) => values.join(' ').toLocaleLowerCase().includes(query);
  const shortcuts = workspaceShortcuts.filter((item) => matches(item.title, item.description, item.keywords));
  const apps = orderedAppCenterApps().filter((app) => matches(app.displayName, app.appId, app.description || ''));
  const registeredIds = new Set(asArray(state.appCenterApps).map((app) => app.appId));
  const pending = pendingWorkspaceCenters.filter((center) => (
    !registeredIds.has(center.title.toLowerCase().replaceAll(' ', '-'))
    && matches(center.title, center.description, center.keywords)
  ));
  const count = shortcuts.length + apps.length + pending.length;
  if (workbenchSearchResult) workbenchSearchResult.textContent = query ? `${count} 个匹配入口` : '';
  const catalogStatus = currentAdminAccessError()?.message || (state.appCenterAppsError
    ? `应用目录刷新失败：${state.appCenterAppsError}。${state.workbenchCatalogLoadedAt ? '保留上次成功读取的目录，请重试刷新。' : '尚未读取到服务器目录，当前仅显示内置入口。'}`
    : state.workbenchCatalogLoadedAt
      ? `目录更新于 ${new Date(state.workbenchCatalogLoadedAt).toLocaleTimeString('zh-CN')}。目录登记不代表服务健康。`
      : '正在读取应用目录，服务状态尚未确认。');
  workbenchContent.innerHTML = `
    ${shortcuts.length ? `
      <section class="workbench-section" aria-labelledby="workbench-tasks-heading">
        <div class="workbench-section-heading"><h3 id="workbench-tasks-heading">常用任务</h3><span>按要做的事找到入口</span></div>
        <div class="workbench-task-grid">${shortcuts.map((item) => `
          <button class="workbench-task" type="button" data-workspace-shortcut="${item.id}">
            <strong>${item.title}<span aria-hidden="true">↗</span></strong>
            <span>${item.description}</span>
          </button>
        `).join('')}</div>
      </section>
    ` : ''}
    ${apps.length ? `
      <section class="workbench-section" aria-labelledby="workbench-apps-heading">
        <div class="workbench-section-heading"><h3 id="workbench-apps-heading">应用与工作空间</h3><span>${apps.length} 个管理入口</span></div>
        <p class="workbench-catalog-status" role="status">${escapeHtml(catalogStatus)}</p>
        <div class="workbench-app-grid">${apps.map((app) => {
          const description = app.appId === MX_INSIGHT_HUB_APP_ID ? '数据中心 · 租户、接口与数据服务'
            : app.appId === 'luopan' ? '独立应用 · 产品网络与更新管理'
              : app.appId === MX_H2I_PRODUCT_ID ? '连接内网 · 独立网络应用'
                : app.appId === APP_CENTER_PRODUCT_ID ? '应用目录 · 产品接入与配置'
                  : app.displayName || app.appId;
          const status = app.enabled === false ? '已停用' : registeredIds.has(app.appId) ? '已登记' : '内置入口';
          return `
            <article class="workbench-app-card">
              <div class="workbench-app-heading"><strong>${escapeHtml(app.displayName || app.appId)}</strong><span class="workbench-tag">${status}</span></div>
              <p>${escapeHtml(description)}</p>
              <button type="button" class="secondary-button" data-workspace-app="${escapeHtml(app.appId)}" aria-label="管理应用：${escapeHtml(app.displayName || app.appId)}">管理应用 →</button>
            </article>
          `;
        }).join('')}</div>
      </section>
    ` : ''}
    ${pending.length ? `
      <details class="workbench-pending" ${query ? 'open' : ''}>
        <summary>更多中心 <span>${pending.length} 个管理入口待接入</span></summary>
        <p>这些中心将逐步接入当前工作台；此处不代表其服务运行状态。</p>
        <div class="workbench-app-grid">${pending.map((center) => `
          <article class="workbench-app-card is-pending"><strong>${center.title}</strong><p>${center.description}</p><span class="workbench-tag">管理界面待接入</span></article>
        `).join('')}</div>
      </details>
    ` : ''}
    ${!count ? '<div class="empty-state">未找到匹配入口，请尝试“用户”“发版”或应用名称。</div>' : ''}
  `;
}

const internalSubsectionMeta = {
  'identity-applications': { title: '统一认证', subtitle: '接入应用、可信域名与固定回调；发布后核对 Auth 加载状态。' },
  overview: {
    title: 'Internal 基础系统',
    subtitle: 'User Center、RBAC、Config、DNS、Release、E2E Gate、Observability、Admin、Runner、SDK Gateway 都在 Internal 控制面内规划。'
  },
  'user-center': {
    title: 'User Center',
    subtitle: '用户、服务账号、设备身份和初始 Internal01-09 账号都归 Internal 管理。'
  },
  rbac: {
    title: 'RBAC',
    subtitle: '角色、权限、审批确认和 Action Gate 边界在这里收敛，避免 Domestic / Oversea 持有权限真相。'
  },
  'config-center': {
    title: 'Config Center',
    subtitle: 'SSH Profile、runtime policy、订阅 authority、snapshot 和站点配置都从 Internal 下发。'
  },
  'awx-provider': {
    title: 'AWX Provider',
    subtitle: 'AWX 是可选外部执行 Provider；Oversea 默认走 Internal Remote SSH，AWX 配置只在需要对接现有 AWX 时启用。'
  },
  dns: {
    title: 'DNS',
    subtitle: 'Internal CoreDNS authority 管理 split DNS；Domestic 只保留可选 edge cache。'
  },
  mihomo: {
    title: 'Mihomo Authority',
    subtitle: 'Internal 生成 Oversea hysteria2 / mihomo 订阅，Launcher Network 只消费配置快照。'
  },
  release: {
    title: 'Release Center',
    subtitle: '统一 artifact、版本、release notes、灰度、回滚和 Launcher / AppCenter 更新策略。'
  },
  'e2e-gate': {
    title: 'E2E Gate',
    subtitle: 'synthetic probe、runner output、截图和配置快照进入发布门禁。'
  },
  observability: {
    title: 'Observability',
    subtitle: 'H / D / I / O 链路的 trace、log、metric、evidence 都汇总到 Internal。'
  },
  'admin-runner': {
    title: 'Admin / Runner',
    subtitle: '三维拓扑、Action Gates、审批、worker job、rollback 和日志证据共用同一动作模型。'
  },
  'sdk-gateway': {
    title: 'SDK Gateway',
    subtitle: 'Launcher、AppCenter 应用和其他系统通过稳定 SDK 契约进入 Internal 能力。'
  }
};

const evidenceSubsectionMeta = {
  overview: {
    title: 'Evidence History',
    subtitle: '全部 plan、runner、worker、report、rollback 和 gate evidence 汇总在这里。'
  },
  executions: {
    title: 'Execution Evidence',
    subtitle: 'preflight、apply、rollback execution 的状态、确认和门禁结果。'
  },
  'runner-sessions': {
    title: 'Runner Sessions',
    subtitle: 'remote SSH / AWX runner session、命令上下文和边界声明。'
  },
  'worker-jobs': {
    title: 'Worker Jobs',
    subtitle: 'worker job handoff、queue、Action Gate 和后续动作提示。'
  },
  'worker-reports': {
    title: 'Worker Reports',
    subtitle: 'artifact push dry run、stdout / stderr、step reports 和报告状态。'
  },
  rollback: {
    title: 'Rollback Evidence',
    subtitle: '回滚执行、回滚报告和失败恢复链路证据。'
  },
  'audit-log': {
    title: 'Audit / Logs',
    subtitle: '审计、日志和操作历史先归档在 Evidence History，后续拆成独立查询。'
  },
  'release-gate': {
    title: 'Release Gate Evidence',
    subtitle: 'Release Center、E2E Gate、synthetic probe 和发布门禁证据。'
  }
};

const sidebar = document.getElementById('sidebar');
const sidebarCollapse = document.getElementById('sidebar-collapse');
const stateChip = document.getElementById('connection-state');
const appNavToggle = document.getElementById('app-nav-toggle');
const appNavTree = document.getElementById('app-nav-tree');
const workbenchContent = document.getElementById('workbench-content');
const workbenchSearch = document.getElementById('workbench-search');
const workbenchSearchResult = document.getElementById('workbench-search-result');
const workbenchRefresh = document.getElementById('workbench-refresh');
const appCenterHeading = document.getElementById('app-center-heading');
const appCenterSubtitle = document.getElementById('app-center-subtitle');
const appProductsPanel = document.getElementById('app-products-panel');
const appSelectedDetail = document.getElementById('app-selected-detail');
const h2oLaunch = document.getElementById('h2o-launch');
const h2oAdmin = document.getElementById('h2o-admin');
const h2oStatus = document.getElementById('h2o-status');
const h2oNetwork = document.getElementById('h2o-network');
const launcherFoundationOverview = document.getElementById('launcher-foundation-overview');
const serverInput = document.getElementById('server-input');
const opsTokenInput = document.getElementById('ops-token-input');
const opsTokenForm = document.getElementById('ops-token-form');
const opsTokenApply = document.getElementById('ops-token-apply');
const opsTokenFeedback = document.getElementById('ops-token-feedback');
const platformStatus = document.getElementById('platform-status');
const appRefresh = document.getElementById('app-refresh');
const adminRefresh = document.getElementById('admin-refresh');
const adminHeading = document.getElementById('admin-heading');
const adminGenerated = document.getElementById('admin-generated');
const pipelineList = document.getElementById('pipeline-list');
const pipelineCount = document.getElementById('pipeline-count');
const pipelineTimeline = document.getElementById('pipeline-timeline');
const pipelineSummary = document.getElementById('pipeline-summary');
const pipelineStepper = document.getElementById('pipeline-stepper');
const pipelineActions = document.getElementById('pipeline-actions');
const pipelineHealth = document.getElementById('pipeline-health');
const adminModuleTabs = Array.from(document.querySelectorAll('.admin-module-tab'));
const adminSections = Array.from(document.querySelectorAll('.admin-section'));
const adminSubnav = document.getElementById('admin-subnav');
const adminSubnavKicker = document.getElementById('admin-subnav-kicker');
const adminSubnavTitle = document.getElementById('admin-subnav-title');
const adminSubnavItems = document.getElementById('admin-subnav-items');
const deploymentTitle = document.getElementById('deployment-title');
const deploymentSubtitle = document.getElementById('deployment-subtitle');
const deploymentSiteCount = document.getElementById('deployment-site-count');
const setupGuide = document.getElementById('setup-guide');
const dashboardGuidance = document.getElementById('dashboard-guidance');
const siteWorkbench = document.getElementById('site-workbench');
const foundationHeading = document.getElementById('foundation-heading');
const foundationSubtitle = document.getElementById('foundation-subtitle');
const foundationGrid = document.getElementById('foundation-grid');
const evidenceHeading = document.getElementById('evidence-heading');
const evidenceSubtitle = document.getElementById('evidence-subtitle');
const evidenceHistory = document.getElementById('evidence-history');
const adminConsole = document.getElementById('admin-console');
const adminInspector = document.getElementById('admin-inspector');
const inspectorToggle = document.getElementById('inspector-toggle');
const inspectorKind = document.getElementById('inspector-kind');
const inspectorTitle = document.getElementById('inspector-title');
const inspectorMeta = document.getElementById('inspector-meta');
const inspectorStatus = document.getElementById('inspector-status');
const inspectorFacts = document.getElementById('inspector-facts');
const inspectorNext = document.getElementById('inspector-next');
const inspectorEvidence = document.getElementById('inspector-evidence');
const consoleInternalState = document.getElementById('console-internal-state');
const consoleStoreDriver = document.getElementById('console-store-driver');
const consoleExecutionProvider = document.getElementById('console-execution-provider');
const consoleGateState = document.getElementById('console-gate-state');
const consoleEvidenceCount = document.getElementById('console-evidence-count');
const consoleOsScope = document.getElementById('console-os-scope');
const consolePrincipal = document.getElementById('console-principal');
const consolePrincipalScope = document.getElementById('console-principal-scope');
const metricSiteSlots = document.getElementById('metric-site-slots');
const metricRollbacks = document.getElementById('metric-rollbacks');
const metricReleases = document.getElementById('metric-releases');
const metricTests = document.getElementById('metric-tests');
const sshProfileCount = document.getElementById('ssh-profile-count');
const sshProfilePanel = document.querySelector('.ssh-profile-panel');
const sshProfileForm = document.getElementById('ssh-profile-form');
const sshProfileId = document.getElementById('ssh-profile-id');
const sshProfileSiteId = document.getElementById('ssh-profile-site-id');
const sshProfileKind = document.getElementById('ssh-profile-kind');
const sshProfileDomesticNetworkModeField = document.getElementById('ssh-profile-domestic-network-mode-field');
const sshProfileDomesticNetworkMode = document.getElementById('ssh-profile-domestic-network-mode');
const sshProfileDomesticOverseaSiteField = document.getElementById('ssh-profile-domestic-oversea-site-field');
const sshProfileDomesticOverseaSite = document.getElementById('ssh-profile-domestic-oversea-site');
const sshProfileHost = document.getElementById('ssh-profile-host');
const sshProfileUser = document.getElementById('ssh-profile-user');
const sshProfilePassword = document.getElementById('ssh-profile-password');
const sshProfileRotateKey = document.getElementById('ssh-profile-rotate-key');
const sshProfilePort = document.getElementById('ssh-profile-port');
const sshProfileHy2Ports = document.getElementById('ssh-profile-hy2-ports');
const sshProfileHealthPort = document.getElementById('ssh-profile-health-port');
const sshProfileBandwidthMode = document.getElementById('ssh-profile-bandwidth-mode');
const sshProfileBandwidthUp = document.getElementById('ssh-profile-bandwidth-up');
const sshProfileBandwidthDown = document.getElementById('ssh-profile-bandwidth-down');
const sshProfileWorkerInternalUrl = document.getElementById('ssh-profile-worker-internal-url');
const sshProfileOverseaCallbackUrl = document.getElementById('ssh-profile-oversea-callback-url');
const sshProfileStrict = document.getElementById('ssh-profile-strict');
const sshProfileBatchMode = document.getElementById('ssh-profile-batch-mode');
const sshProfileTimeout = document.getElementById('ssh-profile-timeout');
const sshProfileIdentity = document.getElementById('ssh-profile-identity');
const sshProfileKnownHosts = document.getElementById('ssh-profile-known-hosts');
const sshProfileConfigFile = document.getElementById('ssh-profile-config-file');
const sshProfileHostKeyAlias = document.getElementById('ssh-profile-host-key-alias');
const sshProfileSave = document.getElementById('ssh-profile-save');
const sshProfileRefreshHostKey = document.getElementById('ssh-profile-refresh-host-key');
const sshProfileBootstrap = document.getElementById('ssh-profile-bootstrap');
const sshProfileCreatePlan = document.getElementById('ssh-profile-create-plan');
const sshProfileShadowSetup = document.getElementById('ssh-profile-shadow-setup');
const sshProfileFeedback = document.getElementById('ssh-profile-feedback');
const sshProfileBootstrapResult = document.getElementById('ssh-profile-bootstrap-result');
const sshProfileShadowResult = document.getElementById('ssh-profile-shadow-result');
const sshProfileList = document.getElementById('ssh-profile-list');
const sshReadinessStatus = document.getElementById('ssh-readiness-status');
const sshProfileReadinessRun = document.getElementById('ssh-profile-readiness-run');
const sshProfileReadinessExecute = document.getElementById('ssh-profile-readiness-execute');
const sshProfilePolicyEnable = document.getElementById('ssh-profile-policy-enable');
const sshProfileReadiness = document.getElementById('ssh-profile-readiness');
const awxProviderCount = document.getElementById('awx-provider-count');
const awxProviderPanel = document.querySelector('.awx-provider-panel');
const awxProviderForm = document.getElementById('awx-provider-form');
const awxProviderId = document.getElementById('awx-provider-id');
const awxProviderName = document.getElementById('awx-provider-name');
const awxProviderStatus = document.getElementById('awx-provider-status');
const awxProviderKind = document.getElementById('awx-provider-kind');
const awxProviderBaseUrl = document.getElementById('awx-provider-base-url');
const awxProviderOrganization = document.getElementById('awx-provider-organization');
const awxProviderProject = document.getElementById('awx-provider-project');
const awxProviderInventoryPrefix = document.getElementById('awx-provider-inventory-prefix');
const awxProviderCredentialPrefix = document.getElementById('awx-provider-credential-prefix');
const awxProviderTemplatePrefix = document.getElementById('awx-provider-template-prefix');
const awxProviderVerifyTls = document.getElementById('awx-provider-verify-tls');
const awxProviderTimeout = document.getElementById('awx-provider-timeout');
const awxProviderToken = document.getElementById('awx-provider-token');
const awxProviderSave = document.getElementById('awx-provider-save');
const awxProviderCheckRun = document.getElementById('awx-provider-check-run');
const awxProviderFeedback = document.getElementById('awx-provider-feedback');
const awxProviderCheck = document.getElementById('awx-provider-check');
const awxRuntimeGates = document.getElementById('awx-runtime-gates');
const awxProviderList = document.getElementById('awx-provider-list');
const topologyCanvas = document.getElementById('topology-canvas');
const appEditorBackdrop = document.getElementById('app-editor-backdrop');
const appEditorDrawer = document.getElementById('app-editor-drawer');
const userEditorBackdrop = document.getElementById('user-editor-backdrop');
const userEditorDrawer = document.getElementById('user-editor-drawer');
const mxH2iLeaseBackdrop = document.getElementById('mx-h2i-lease-backdrop');
const mxH2iLeaseDrawer = document.getElementById('mx-h2i-lease-drawer');
const evidenceBackdrop = document.getElementById('evidence-backdrop');
const evidenceDrawer = document.getElementById('evidence-drawer');
const evidenceClose = document.getElementById('evidence-close');
const evidenceKind = document.getElementById('evidence-kind');
const evidenceTitle = document.getElementById('evidence-title');
const evidenceMeta = document.getElementById('evidence-meta');
const evidenceSummary = document.getElementById('evidence-summary');
const evidenceSteps = document.getElementById('evidence-steps');
const evidenceJson = document.getElementById('evidence-json');

let tabs = Array.from(document.querySelectorAll('.nav-tab'));
const views = Array.from(document.querySelectorAll('.view'));
const navGroups = Array.from(document.querySelectorAll('.nav-group'));
const boundNavTabs = new WeakSet();

function appSurfaceForTab(tab) {
  return tab?.dataset?.appSurface === 'dashboard' ? 'dashboard' : 'product';
}

function primaryNavTabIsActive(tab) {
  if (state.activeView === 'workbench') return tab.dataset.view === 'workbench';
  if (state.activeView === 'app-center') {
    const appId = tab.dataset.appNode || APP_CENTER_PRODUCT_ID;
    if (tab.dataset.view !== 'app-center' || appId !== state.activeAppNode) return false;
    return appId !== MX_H2I_PRODUCT_ID || appSurfaceForTab(tab) === state.mxH2iSurface;
  }
  return tab.dataset.view === 'admin'
    && workspaceGroupForAdminNav(adminNavFromElement(tab)) === activeAdminWorkspaceGroup();
}

function handlePrimaryNavTabClick(tab) {
  state.hoverAdminMenu = null;
  if (tab.dataset.view === 'admin') {
    const menuName = workspaceGroupForAdminNav(adminNavFromElement(tab));
    const sameActiveMenu = state.activeView === 'admin' && activeAdminWorkspaceGroup() === menuName;
    if (!state.sidebarCollapsed && sameActiveMenu) {
      state.adminNavCollapsed[menuName] = !adminNavIsCollapsed(menuName);
      renderAdminShell();
      return;
    }
    state.adminNavCollapsed[menuName] = false;
    setActiveView(tab.dataset.view, adminNavFromElement(tab), {
      appNode: tab.dataset.appNode,
      appSurface: appSurfaceForTab(tab)
    });
    return;
  }
  setActiveView(tab.dataset.view, adminNavFromElement(tab), {
    appNode: tab.dataset.appNode,
    appSurface: appSurfaceForTab(tab)
  });
}

function bindPrimaryNavTab(tab) {
  if (!tab || boundNavTabs.has(tab)) return;
  boundNavTabs.add(tab);
  tab.addEventListener('click', () => {
    handlePrimaryNavTabClick(tab);
  });
  tab.addEventListener('mouseenter', () => {
    previewCollapsedAdminSubnav(tab);
  });
  tab.addEventListener('focus', () => {
    previewCollapsedAdminSubnav(tab);
  });
}

function refreshNavTabs() {
  tabs = Array.from(document.querySelectorAll('.nav-tab'));
  for (const tab of tabs) bindPrimaryNavTab(tab);
}

const serviceOperationsPanel = createServiceOperations(document.getElementById('service-operations-panel'), {
  request: fetchJson,
  serverKey: () => normalizedServerBase(),
  isVisible: () => state.activeView === 'admin' && state.adminSection === 'services'
});
const identityApplicationsPanel = createIdentityApplications(document.getElementById('identity-applications-panel'), {
  request: fetchJson,
  serverKey: () => normalizedServerBase(),
  onPublish: () => {
    serviceOperationsPanel.select('launcher', 'deploy');
    setActiveView('admin', { menu: 'operations', section: 'services', subsection: 'services' });
  }
});

refreshNavTabs();
document.getElementById('gate-login').addEventListener('click', () => {
  const entry = adminSession.entry();
  if (entry?.unavailable) { adminSession.refresh().then(renderLoginGate); return; }
  document.getElementById(entry?.authenticated && !entry.bindingRequired ? 'admin-account-switch' : 'admin-account-login').click();
});
document.getElementById('gate-switch').addEventListener('click', () => { location.assign('/auth/admin/login?select=1'); });
document.getElementById('gate-refresh').addEventListener('click', async (event) => {
  event.currentTarget.disabled = true;
  try { await adminSession.refresh(); renderLoginGate(); }
  finally { document.getElementById('gate-refresh').disabled = false; }
});
document.getElementById('gate-signout').addEventListener('click', () => document.getElementById('admin-account-logout').click());
document.getElementById('ops-session-logout').addEventListener('click', () => { clearOpsToken(); location.reload(); });
document.getElementById('gate-token-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button'), input = document.getElementById('gate-token');
  const feedback = document.getElementById('gate-token-error');
  if (button.disabled) return;
  const selectedServer = document.getElementById('gate-server').value;
  button.disabled = true; feedback.textContent = '';
  try {
    // Failed discovery does not establish that this is a private Ops endpoint.
    const mode = await adminSession.opsLoginMode();
    if (mode === 'session') {
      await adminSession.signInWithOps(input.value.trim());
    } else {
      setServerBaseInputValue(selectedServer);
      opsTokenInput.value = input.value.trim(); bindOpsTokenToCurrentServer();
      await applyOpsToken();
      if (!managementSignedIn()) throw new Error(opsTokenFeedback?.textContent || 'Token 验证失败，请检查凭证与服务器地址。');
    }
    input.value = '';
    renderLoginGate();
    await refreshProducts();
  } catch (error) { feedback.textContent = error.message; input.value = ''; }
  finally { button.disabled = false; }
});
void boot();

if (workbenchSearch) workbenchSearch.addEventListener('input', () => renderWorkbench());
if (workbenchContent) {
  workbenchContent.addEventListener('click', (event) => {
    const shortcut = event.target.closest('[data-workspace-shortcut]');
    const target = workspaceShortcuts.find((item) => item.id === shortcut?.dataset.workspaceShortcut);
    if (target) {
      setActiveView(target.nav ? 'admin' : 'app-center', target.nav || {}, target);
      return;
    }
    const appButton = event.target.closest('[data-workspace-app]');
    if (appButton && appCenterAppById(appButton.dataset.workspaceApp)) {
      setActiveView('app-center', {}, { appNode: appButton.dataset.workspaceApp });
    }
  });
}
if (workbenchRefresh) {
  workbenchRefresh.addEventListener('click', async () => {
    workbenchRefresh.disabled = true;
    workbenchRefresh.textContent = '正在刷新…';
    try {
      await refreshAppCenterNetwork();
    } finally {
      workbenchRefresh.disabled = false;
      workbenchRefresh.textContent = '刷新应用目录';
    }
  });
}

if (h2oLaunch) {
  h2oLaunch.addEventListener('click', () => {
    void launchHdiProduct();
  });
}

if (h2oAdmin) {
  h2oAdmin.addEventListener('click', () => {
    void api.openAdmin(serverInput.value);
  });
}

if (appNavToggle) {
  appNavToggle.addEventListener('click', () => {
    state.appNavCollapsed = !state.appNavCollapsed;
    renderAppNav();
  });
}

serverInput.addEventListener('input', () => {
  clearOpsTokenIfServerBaseChanged();
  adminSession.reset();
  registrationUi.reset();
  if (synchronizeLauncherNetworkServerScope(serverInput.value)) {
    serviceOperationsPanel.reset();
    identityApplicationsPanel.reset();
    renderAppNav();
    renderWorkbench();
  }
});

serverInput.addEventListener('change', () => {
  clearOpsTokenIfServerBaseChanged();
  synchronizeLauncherNetworkServerScope(serverInput.value);
  void persistConfig();
  void adminSession.refresh();
});

if (opsTokenInput) {
  opsTokenInput.addEventListener('input', () => {
    bindOpsTokenToCurrentServer();
    renderLoginGate();
  });
}

if (opsTokenForm) {
  opsTokenForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void applyOpsToken();
  });
}

appRefresh.addEventListener('click', () => {
  void refreshProducts();
});

adminRefresh.addEventListener('click', () => {
  void refreshAdmin();
});

sidebarCollapse.addEventListener('click', () => {
  if (window.matchMedia('(max-width: 900px)').matches) {
    const open = !document.body.classList.contains('is-mobile-nav-open');
    if (!open) { closeMobileNavigation(); return; }
    // Mobile navigation uses the full tree, regardless of the desktop rail state.
    state.sidebarCollapsed = false;
    sidebar.classList.remove('is-collapsed', 'is-subnav-open');
    renderAppNav();
    renderAdminSubnav();
    document.body.classList.add('is-mobile-nav-open');
    document.querySelector('.workspace').inert = true;
    document.getElementById('account-menu').open = false;
    document.getElementById('sidebar-backdrop').hidden = false;
    sidebarCollapse.setAttribute('aria-expanded', 'true');
    document.getElementById('sidebar-mobile-close').focus();
    return;
  }
  state.sidebarCollapsed = !state.sidebarCollapsed;
  state.hoverAdminMenu = null;
  if (!state.sidebarCollapsed && state.activeView === 'admin') {
    state.adminNavCollapsed[activeAdminWorkspaceGroup()] = false;
  }
  sidebar.classList.toggle('is-collapsed', state.sidebarCollapsed);
  sidebar.classList.toggle('is-subnav-open', state.sidebarCollapsed && state.activeView === 'admin');
  sidebarCollapse.setAttribute('aria-expanded', state.sidebarCollapsed ? 'false' : 'true');
  sidebarCollapse.setAttribute('aria-label', state.sidebarCollapsed ? '展开导航' : '收起导航');
  sidebarCollapse.title = state.sidebarCollapsed ? '展开导航' : '收起导航';
  renderAppNav();
  renderAdminSubnav();
  requestAnimationFrame(() => resizeTopology());
});

const accountMenu = document.getElementById('account-menu');
const accountSummary = accountMenu.querySelector('summary');
document.addEventListener('click', event => {
  if (accountMenu.open && !accountMenu.contains(event.target)) accountMenu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (accountMenu.open) {
    accountMenu.open = false;
    accountSummary.focus();
  }
  closeMobileNavigation();
});
accountMenu.addEventListener('focusout', event => {
  if (event.relatedTarget && !accountMenu.contains(event.relatedTarget)) accountMenu.open = false;
});
document.getElementById('sidebar-backdrop').addEventListener('click', () => closeMobileNavigation());
document.getElementById('sidebar-mobile-close').addEventListener('click', () => closeMobileNavigation());
const compactNavigation = window.matchMedia('(max-width: 900px)');
function syncNavigationViewport() {
  closeMobileNavigation();
  sidebarCollapse.setAttribute('aria-expanded', String(!compactNavigation.matches && !state.sidebarCollapsed));
  sidebarCollapse.setAttribute('aria-label', compactNavigation.matches || state.sidebarCollapsed ? '展开导航' : '收起导航');
  sidebarCollapse.title = sidebarCollapse.getAttribute('aria-label');
}
compactNavigation.addEventListener('change', syncNavigationViewport);
syncNavigationViewport();

if (inspectorToggle) {
  inspectorToggle.addEventListener('click', () => {
    state.inspectorCollapsed = !state.inspectorCollapsed;
    renderInspectorChrome();
    requestAnimationFrame(() => resizeTopology());
  });
}

sidebar.addEventListener('mouseleave', () => {
  if (!state.sidebarCollapsed) return;
  state.hoverAdminMenu = null;
  sidebar.classList.toggle('is-subnav-open', state.activeView === 'admin');
  renderAdminSubnav();
});

for (const tab of adminModuleTabs) {
  tab.addEventListener('click', (event) => {
    event.stopPropagation();
    handleAdminModuleNavigation(tab);
  });
}

if (adminSubnavItems) {
  adminSubnavItems.addEventListener('click', (event) => {
    const tab = event.target.closest?.('.admin-module-tab');
    if (!tab) return;
    handleAdminModuleNavigation(tab);
  });
}

document.addEventListener('click', (event) => {
  const tab = event.target.closest?.('.admin-module-tab');
  if (!tab) return;
  event.stopPropagation();
  handleAdminModuleNavigation(tab);
}, true);

function handleAdminModuleNavigation(tab) {
  closeMobileNavigation();
  if (state.activeView !== 'admin') {
    setActiveView('admin', adminNavFromElement(tab));
    return;
  }
  applyAdminNavigation(adminNavFromElement(tab), { stopSetupMessage: 'Stopped because the operator changed sections.' });
  state.adminNavCollapsed[activeAdminWorkspaceGroup()] = false;
  state.hoverAdminMenu = null;
  renderAdminShell();
  if (state.dashboard && state.adminSection === 'deployment') {
    const active = activePipelineForCurrentDeployment(state.dashboard.siteSlotPipelines || []);
    state.selectedPlanId = active?.planId || null;
    state.selectedSiteId = active?.siteId || state.selectedSiteId;
    renderAdminDashboard(state.dashboard);
    if (state.selectedPlanId) void refreshPipelineDetail(state.selectedPlanId);
  } else if (state.dashboard) {
    renderAdminDashboard(state.dashboard);
  }
}

sshProfileForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveSshProfile();
});

sshProfileCreatePlan.addEventListener('click', () => {
  void createPlanFromSshProfile();
});

sshProfileShadowSetup.addEventListener('click', () => {
  void runOverseaShadowSetupFromSshProfile();
});

sshProfileBootstrap.addEventListener('click', () => {
  void bootstrapSshProfile();
});

sshProfileRefreshHostKey.addEventListener('click', () => {
  void refreshSshHostKey();
});

sshProfileReadinessRun.addEventListener('click', () => {
  void checkSshProfileReadiness(false);
});

sshProfileReadinessExecute.addEventListener('click', () => {
  void checkSshProfileReadiness(true);
});

sshProfilePolicyEnable.addEventListener('click', () => {
  void allowSshProfileReadonlyPolicy();
});

awxProviderForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void saveAwxProvider();
});

awxProviderCheckRun.addEventListener('click', () => {
  void checkAwxProviderFromForm();
});

sshProfileKind.addEventListener('change', () => {
  syncSshProfilePlanNetworkFields({ reset: true });
});

sshProfileDomesticNetworkMode.addEventListener('change', () => {
  syncSshProfilePlanNetworkFields();
});

sshProfileSiteId.addEventListener('change', () => {
  syncSshProfilePlanNetworkFields({ reset: true });
});

for (const control of [
  sshProfileSiteId,
  sshProfileKind,
  sshProfileDomesticNetworkMode,
  sshProfileDomesticOverseaSite,
  sshProfileHost,
  sshProfileUser,
  sshProfilePassword,
  sshProfileRotateKey,
  sshProfilePort,
  sshProfileHy2Ports,
  sshProfileHealthPort,
  sshProfileBandwidthMode,
  sshProfileBandwidthUp,
  sshProfileBandwidthDown,
  sshProfileWorkerInternalUrl,
  sshProfileOverseaCallbackUrl,
  sshProfileStrict,
  sshProfileBatchMode,
  sshProfileTimeout,
  sshProfileIdentity,
  sshProfileKnownHosts,
  sshProfileConfigFile,
  sshProfileHostKeyAlias
]) {
  control.addEventListener('input', () => {
    renderSshProfileSaveState();
  });
  control.addEventListener('change', () => {
    renderSshProfileSaveState();
  });
}

evidenceClose.addEventListener('click', () => {
  closeEvidenceDrawer();
});

evidenceBackdrop.addEventListener('click', () => {
  closeEvidenceDrawer();
});

if (appEditorBackdrop) {
  appEditorBackdrop.addEventListener('click', () => {
    if (state.dnsCenter.drawer) {
      closeDnsRouteEditorDrawer();
      return;
    }
    closeAppCatalogEditor();
  });
}

if (userEditorBackdrop) {
  userEditorBackdrop.addEventListener('click', () => {
    if (state.releaseCenter.drawer) {
      closeReleaseCenterDrawer();
      return;
    }
    closeUserEditorDrawer();
  });
}

if (mxH2iLeaseBackdrop) {
  mxH2iLeaseBackdrop.addEventListener('click', () => closeMxH2iLeaseDrawer());
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Tab' && mxH2iLeaseDrawer && !mxH2iLeaseDrawer.hidden) {
    trapMxH2iLeaseDrawerFocus(event);
    return;
  }
  if (event.key === 'Escape' && mxH2iLeaseDrawer && !mxH2iLeaseDrawer.hidden) {
    event.preventDefault();
    closeMxH2iLeaseDrawer();
    return;
  }
  if (event.key === 'Escape' && userEditorDrawer && !userEditorDrawer.hidden) {
    if (state.releaseCenter.drawer) {
      closeReleaseCenterDrawer();
      return;
    }
    closeUserEditorDrawer();
    return;
  }
  if (event.key === 'Escape' && appEditorDrawer && !appEditorDrawer.hidden) {
    if (state.dnsCenter.drawer) {
      closeDnsRouteEditorDrawer();
    } else {
      closeAppCatalogEditor();
    }
    return;
  }
  if (event.key === 'Escape' && !evidenceDrawer.hidden) {
    closeEvidenceDrawer();
  }
});

async function boot() {
  renderWorkbench();
  setServerBaseInputValue(serverInput.value || defaultServerBaseUrl());
  const config = await api.getConfig();
  setServerBaseInputValue(config.serverBaseUrl || serverInput.value || defaultServerBaseUrl());
  initTopologyScene();
  await adminSession.refresh();
  renderLoginGate();
  if (managementSignedIn()) await refreshProducts();
  const status = await api.getStatus();
  renderStatus(status);
}

window.addEventListener('beforeunload', () => disposeMxH2iTopology());
window.addEventListener('mx-theme-change', refreshTopologyTheme);

function adminNavFromElement(element) {
  return {
    menu: element.dataset.adminMenu,
    section: element.dataset.adminSection,
    subsection: element.dataset.adminSubsection,
    deploymentKind: element.dataset.deploymentKind
  };
}

function adminNavIsCollapsed(menuName) {
  return state.adminNavCollapsed?.[menuName] === true;
}

function previewCollapsedAdminSubnav(tab) {
  if (!state.sidebarCollapsed || tab.dataset.view !== 'admin') return;
  state.hoverAdminMenu = workspaceGroupForAdminNav(adminNavFromElement(tab));
  sidebar.classList.add('is-subnav-open');
  renderAdminSubnav();
}

function setActiveView(view, nav = {}, options = {}) {
  closeMobileNavigation();
  const nextAppNode = options.appNode || state.activeAppNode || 'appcenter';
  const nextMxH2iSurface = options.appSurface === 'dashboard' ? 'dashboard' : 'product';
  if (view !== 'app-center' || nextAppNode !== MX_H2I_PRODUCT_ID || nextMxH2iSurface !== 'dashboard') {
    disposeMxH2iTopology();
  }
  if (view !== 'admin' && state.setupRun.active) {
    clearSetupRun('Stopped because the operator left I-HDO.', 'stopped');
  }
  if (view === 'admin') {
    applyAdminNavigation(nav);
    state.adminNavCollapsed[activeAdminWorkspaceGroup()] = false;
  }
  state.activeView = ['workbench', 'admin'].includes(view) ? view : 'app-center';
  if (state.activeView === 'app-center') {
    state.activeAppNode = nextAppNode;
    state.mxH2iSurface = state.activeAppNode === MX_H2I_PRODUCT_ID ? nextMxH2iSurface : 'product';
    if (state.mxH2iSurface === 'product') state.appNavCollapsed = false;
  }
  if (state.activeView !== 'app-center'
    || state.activeAppNode !== MX_H2I_PRODUCT_ID
    || state.mxH2iSurface !== 'dashboard') {
    closeMxH2iLeaseDrawer({ restoreFocus: false });
  }
  if (state.activeView !== 'admin') {
    state.hoverAdminMenu = null;
    sidebar.classList.remove('is-subnav-open');
  } else {
    sidebar.classList.toggle('is-subnav-open', state.sidebarCollapsed);
  }
  for (const tab of tabs) {
    tab.classList.toggle('is-active', primaryNavTabIsActive(tab));
  }
  for (const item of views) {
    item.classList.toggle('is-active', item.id === `view-${state.activeView}`);
  }
  renderAppNav();
  if (state.activeView === 'workbench') renderWorkbench();
  if (state.activeView === 'app-center') {
    renderAppCenterShell();
    if (state.activeAppNode === MX_INSIGHT_HUB_APP_ID
      && !state.insightHubOverview
      && !state.insightHubOverviewError
      && !state.insightHubOverviewBusy) {
      void loadInsightHubOverview();
    }
  }
  renderAdminShell();
  if (state.activeView === 'admin' && !state.dashboard) {
    void refreshAdmin();
  }
  if (state.activeView === 'admin' && state.dashboard) {
    renderAdminDashboard(state.dashboard);
  }
  if (state.activeView === 'admin') {
    requestAnimationFrame(() => resizeTopology());
  }
}

function applyAdminNavigation(nav = {}, options = {}) {
  const menu = adminMenuMeta[nav.menu] ? nav.menu : state.adminMenu;
  const meta = adminMenuMeta[menu] || adminMenuMeta.operations;
  const previousSection = state.adminSection;
  const previousKind = state.deploymentKind;
  state.adminMenu = menu;
  state.adminSection = nav.section || meta.defaultSection;
  state.adminSubsection = nav.subsection || meta.defaultSubsection;
  if (nav.deploymentKind) {
    state.deploymentKind = ['domestic', 'oversea', 'internal'].includes(nav.deploymentKind) ? nav.deploymentKind : 'oversea';
  }
  const changedDeployment = previousKind !== state.deploymentKind;
  const changedSection = previousSection !== state.adminSection;
  if ((changedDeployment || changedSection) && state.setupRun.active) {
    clearSetupRun(options.stopSetupMessage || 'Stopped because the operator changed sections.', 'stopped');
  }
  if (changedDeployment) {
    state.selectedSiteId = null;
    state.selectedPlanId = null;
    state.selectedSshProfileId = null;
    state.selectedAction = null;
    state.actionFeedback = null;
    state.sshProfileBootstrap = null;
    state.sshProfileShadowSetup = null;
    state.sshProfileReadiness = null;
    state.sshRuntimePolicy = null;
    closeEvidenceDrawer();
  }
}

async function refreshProducts() {
  const products = await api.getProducts();
  const hdi = products.find((product) => product.id === 'hdi');
  if (h2oStatus) h2oStatus.textContent = hdi && hdi.status === 'installed' ? 'Installed' : 'Not installed';
  await refreshAppCenterNetwork();
}

function applyAppCenterRegistryPayloads(appPayload, productPayload) {
  state.appCenterAppsError = appPayload.error || null;
  if (!appPayload.error) {
    state.appCenterApps = asArray(appPayload.apps);
    state.workbenchCatalogLoadedAt = new Date().toISOString();
  }
  state.launcherProductsError = productPayload.error || null;
  if (!productPayload.error) state.launcherProducts = asArray(productPayload.products);
}

async function refreshAppCenterNetwork() {
  const requestScope = captureLauncherNetworkRequestScope();
  const [appPayload, productPayload, leasePayload, productUserAccessPayload, dnsRoutesPayload, templatesPayload, serviceVipSmokePayload] = await Promise.all([
    loadAppCenterApps(),
    loadLauncherProductNetworks(),
    loadLauncherNetworkLeases(),
    loadMxH2iProductUserAccessList(),
    loadDnsReverseProxyRoutes(),
    loadAppOnboardingTemplates(),
    loadLauncherServiceVipSmokes()
  ]);
  if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return;
  applyAppCenterRegistryPayloads(appPayload, productPayload);
  state.appOnboardingTemplates = asArray(templatesPayload.templates);
  state.appOnboardingTemplatesError = templatesPayload.error || null;
  state.launcherServiceVipSmokes = asArray(serviceVipSmokePayload.smokes);
  state.launcherServiceVipSmokesError = serviceVipSmokePayload.error || null;
  state.launcherLeases = asArray(leasePayload.leases);
  state.launcherLeasesError = leasePayload.error || null;
  applyLauncherProductUserAccessLists({
    [MX_H2I_PRODUCT_ID]: productUserAccessPayload
  });
  const selectedProductId = launcherNetworkSelectedProductId();
  if (selectedProductId !== LAUNCHER_NETWORK_ALL_PRODUCTS && selectedProductId !== MX_H2I_PRODUCT_ID) {
    await ensureLauncherProductUserAccess(selectedProductId, { force: true, render: false });
  }
  state.dnsCenter.routes = asArray(dnsRoutesPayload.routes);
  state.dnsCenter.routesError = dnsRoutesPayload.error || null;
  renderLauncherFoundationOverview();
  renderAppCenterShell();
}

async function persistConfig() {
  const current = await api.getConfig();
  await api.saveConfig({
    serverBaseUrl: serverInput.value,
    productConfigs: current.productConfigs || {}
  });
}

async function launchHdiProduct() {
  await persistConfig();
  stateChip.textContent = 'Starting';
  stateChip.dataset.state = 'connecting';
  const result = await api.launchProduct({
    productId: 'hdi',
    serverBaseUrl: serverInput.value
  });
  if (!result.ok) {
    stateChip.textContent = 'Missing service';
    stateChip.dataset.state = 'error';
    platformStatus.textContent = result.error || 'Service required';
  }
}

async function refreshAdmin() {
  await persistConfig();
  const launcherNetworkRequestScope = captureLauncherNetworkRequestScope();
  renderAdminLoading();
  try {
    const [
      dashboard,
      profilePayload,
      overseaPayload,
      userCenterPayload,
      appCenterAppsPayload,
      appOnboardingTemplatesPayload,
      launcherProductsPayload,
      launcherLeasesPayload,
      mxH2iProductUserAccessPayload,
      domesticRuntimePayload,
      secretCenterPayload,
      dnsPolicyPayload,
      dnsRoutesPayload,
      gatewayRuntimePayload,
      sdkGatewayPayload
    ] = await Promise.all([
      fetchJson('/internal/v1/admin/dashboard'),
      loadSshProfiles(),
      loadOverseaOverview(),
      loadUserCenterOverview(),
      loadAppCenterApps(),
      loadAppOnboardingTemplates(),
      loadLauncherProductNetworks(),
      loadLauncherNetworkLeases(),
      loadMxH2iProductUserAccessList(),
      loadDomesticRuntimeConfigs(),
      loadSecretCenter(),
      loadDnsPolicyCenter(),
      loadDnsReverseProxyRoutes(),
      loadGatewayRuntimeConfig(),
      loadSdkGatewayManifest()
    ]);
    if (!isLauncherNetworkRequestScopeCurrent(launcherNetworkRequestScope)) return;
    state.dashboard = dashboard;
    state.sshProfiles = asArray(profilePayload.profiles);
    state.userCenter.users = asArray(userCenterPayload.users);
    state.userCenter.roles = asArray(userCenterPayload.roles);
    state.userCenter.overseaEntitlements = asArray(userCenterPayload.overseaEntitlements);
    state.userCenter.systemSubscriptions = userCenterPayload.systemSubscriptions || null;
    if (userCenterPayload.error) {
      state.userCenter.feedback = { kind: 'error', message: userCenterPayload.error };
    } else if (userCenterPayload.systemSubscriptionsError) {
      state.userCenter.feedback = { kind: 'warning', message: `System subscriptions unavailable: ${userCenterPayload.systemSubscriptionsError}` };
    }
    state.awxProviders = asArray(dashboard.awxProviders);
    applyAppCenterRegistryPayloads(appCenterAppsPayload, launcherProductsPayload);
    state.appOnboardingTemplates = asArray(appOnboardingTemplatesPayload.templates);
    state.appOnboardingTemplatesError = appOnboardingTemplatesPayload.error || null;
    state.launcherServiceVipSmokes = asArray(dashboard.launcherServiceVipSmokes);
    state.launcherServiceVipSmokesError = null;
    state.launcherLeases = asArray(launcherLeasesPayload.leases);
    state.launcherLeasesError = launcherLeasesPayload.error || null;
    applyLauncherProductUserAccessLists({
      [MX_H2I_PRODUCT_ID]: mxH2iProductUserAccessPayload
    });
    const selectedProductId = launcherNetworkSelectedProductId();
    if (selectedProductId !== LAUNCHER_NETWORK_ALL_PRODUCTS && selectedProductId !== MX_H2I_PRODUCT_ID) {
      await ensureLauncherProductUserAccess(selectedProductId, { force: true, render: false });
    }
    state.domesticRuntime.configs = asArray(domesticRuntimePayload.configs);
    state.domesticRuntime.error = domesticRuntimePayload.error || null;
    applySecretCenterPayload(secretCenterPayload);
    state.dnsCenter.policy = dnsPolicyPayload.policy || null;
    state.dnsCenter.policies = asArray(dnsPolicyPayload.policies);
    state.dnsCenter.policyError = dnsPolicyPayload.error || null;
    state.dnsCenter.routes = asArray(dnsRoutesPayload.routes);
    state.dnsCenter.routesError = dnsRoutesPayload.error || null;
    applyGatewayRuntimeConfig(gatewayRuntimePayload.config);
    state.dnsCenter.gatewayRuntimeError = gatewayRuntimePayload.error || null;
    state.sdkGateway.manifest = sdkGatewayPayload.gateway || null;
    state.sdkGateway.error = sdkGatewayPayload.error || null;
    renderAppCenterShell();
    state.awxRuntimePolicies = asArray(dashboard.runtimeFeaturePolicies);
    state.overseaOverview = overseaPayload.overview;
    state.overseaOverviewError = overseaPayload.error;
    const pipelines = dashboard.siteSlotPipelines || [];
    const overviewSelectedSiteId = selectedSiteFromOverseaOverview();
    if (state.deploymentKind === 'oversea' && overviewSelectedSiteId) {
      state.selectedSiteId = overviewSelectedSiteId;
      const siteActive = activePipelineForSite(pipelines, 'oversea', overviewSelectedSiteId);
      state.selectedPlanId = siteActive?.planId || null;
    } else {
      const active = selectedOrActivePipelineForCurrentDeployment(pipelines);
      state.selectedPlanId = active?.planId || null;
      state.selectedSiteId = active?.siteId || state.selectedSiteId;
    }
    primeSshProfileForm(pipelines);
    primeAwxProviderForm(state.awxProviders);
    renderAdminDashboard(dashboard);
    if (state.adminSection === 'deployment' && state.selectedPlanId) {
      await refreshPipelineDetail(state.selectedPlanId);
    } else {
      renderEmptyPipeline();
    }
    setConnection('connected', 'Connected', `${dashboard.overview.siteId} / ${dashboard.overview.storeDriver}`);
    return true;
  } catch (error) {
    if (!isLauncherNetworkRequestScopeCurrent(launcherNetworkRequestScope)) return;
    if (state.setupRun.active) {
      clearSetupRun(`Admin API unavailable: ${error.message}`, 'failed');
    }
    state.dashboard = null;
    state.overseaOverview = null;
    applyAppCenterRegistryPayloads({ error: error.message }, { error: error.message });
    state.launcherLeases = [];
    state.launcherLeasesError = error.message;
    state.mxH2iProductUserAccess = null;
    state.mxH2iProductUserAccessError = error.message;
    state.launcherProductUserAccessByProduct = {};
    state.launcherProductUserAccessErrors = {};
    state.domesticRuntime.configs = [];
    state.domesticRuntime.error = error.message;
    state.secretCenter.providers = [];
    state.secretCenter.references = [];
    state.secretCenter.runtimeBindings = [];
    state.secretCenter.error = error.message;
    state.dnsCenter.policy = null;
    state.dnsCenter.policies = [];
    state.dnsCenter.policyError = error.message;
    state.dnsCenter.routes = [];
    state.dnsCenter.routesError = error.message;
    renderAppCenterShell();
    state.overseaOverviewError = error.message;
    renderAdminError(error);
    const access = adminAccessPresentation(error);
    setConnection(access.health === 'failed' ? 'error' : 'connected', access.connection, access.title);
    return false;
  }
}

async function loadOverseaOverview() {
  try {
    const overview = await fetchJson('/internal/v1/admin/oversea');
    return { overview, error: null };
  } catch (error) {
    return { overview: null, error: error.message };
  }
}

async function loadLauncherProductNetworks() {
  try {
    const payload = await fetchJson('/internal/v1/launcher-network/products');
    if (!Array.isArray(payload?.products)) throw new Error('ProductNetwork API returned an invalid products list');
    return { products: payload.products, error: null };
  } catch (error) {
    return { products: [], error: error.message };
  }
}

async function loadLauncherNetworkLeases() {
  try {
    const payload = await fetchJson('/internal/v1/launcher-network/leases');
    return { leases: asArray(payload.leases), error: null };
  } catch (error) {
    return { leases: [], error: error.message };
  }
}

async function loadMxH2iProductUserAccessList() {
  return loadLauncherProductUserAccessList(MX_H2I_PRODUCT_ID);
}

async function loadLauncherProductUserAccessList(productId) {
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(productId)}/user-access`);
    return { productUserAccess: payload.productUserAccess || null, error: null };
  } catch (error) {
    return { productUserAccess: null, error: error.message };
  }
}

function applyLauncherProductUserAccessLists(payloads) {
  const byProduct = { ...(state.launcherProductUserAccessByProduct || {}) };
  const errors = { ...(state.launcherProductUserAccessErrors || {}) };
  for (const [rawProductId, payload] of Object.entries(payloads || {})) {
    const productId = String(rawProductId || '').trim().toLowerCase();
    if (!productId || productId === LAUNCHER_NETWORK_ALL_PRODUCTS) continue;
    if (payload?.error) {
      errors[productId] = payload.error;
    } else {
      byProduct[productId] = payload?.productUserAccess || null;
      delete errors[productId];
    }
  }
  state.launcherProductUserAccessByProduct = byProduct;
  state.launcherProductUserAccessErrors = errors;
  state.mxH2iProductUserAccess = byProduct[MX_H2I_PRODUCT_ID] || null;
  state.mxH2iProductUserAccessError = errors[MX_H2I_PRODUCT_ID] || null;
}

async function ensureLauncherProductUserAccess(productId, options = {}) {
  const normalizedProductId = String(productId || '').trim().toLowerCase();
  if (!normalizedProductId
    || normalizedProductId === LAUNCHER_NETWORK_ALL_PRODUCTS
    || !launcherNetworkStandaloneProducts().some((product) => product.productId === normalizedProductId)) return null;
  const force = options.force === true;
  const cached = Object.prototype.hasOwnProperty.call(state.launcherProductUserAccessByProduct || {}, normalizedProductId);
  const cachedError = Object.prototype.hasOwnProperty.call(state.launcherProductUserAccessErrors || {}, normalizedProductId);
  if (!force && (cached || cachedError)) return launcherNetworkProductUserAccess(normalizedProductId);
  const requestScope = captureLauncherNetworkRequestScope();
  const requestKey = launcherProductUserAccessRequestKey(normalizedProductId, requestScope);
  if (launcherProductUserAccessRequests.has(requestKey)) {
    return launcherProductUserAccessRequests.get(requestKey);
  }
  const request = (async () => {
    const payload = await loadLauncherProductUserAccessList(normalizedProductId);
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return null;
    applyLauncherProductUserAccessLists({ [normalizedProductId]: payload });
    return payload.productUserAccess || null;
  })();
  launcherProductUserAccessRequests.set(requestKey, request);
  try {
    return await request;
  } finally {
    if (launcherProductUserAccessRequests.get(requestKey) === request) {
      launcherProductUserAccessRequests.delete(requestKey);
    }
    const dashboardStillSelected = isLauncherNetworkRequestScopeCurrent(requestScope)
      && launcherNetworkSelectedProductId() === normalizedProductId
      && state.activeView === 'app-center'
      && state.activeAppNode === MX_H2I_PRODUCT_ID
      && state.mxH2iSurface === 'dashboard';
    if (options.render !== false && dashboardStillSelected) renderSelectedAppDetail();
  }
}

async function loadDomesticRuntimeConfigs() {
  try {
    const payload = await fetchJson('/internal/v1/config-center/domestic-runtime-configs');
    return { configs: asArray(payload.configs), error: null };
  } catch (error) {
    return { configs: [], error: error.message };
  }
}

async function loadSecretCenter() {
  try {
    const [providerPayload, referencePayload, runtimePayload] = await Promise.all([
      fetchJson('/internal/v1/config-center/secret-providers'),
      fetchJson('/internal/v1/config-center/secret-references'),
      fetchJson('/internal/v1/config-center/secret-runtime-bindings')
    ]);
    return {
      providers: asArray(providerPayload.providers),
      references: asArray(referencePayload.references),
      runtimeBindings: asArray(runtimePayload.bindings),
      error: null
    };
  } catch (error) {
    return { providers: [], references: [], runtimeBindings: [], error: error.message };
  }
}

function applySecretCenterPayload(payload) {
  state.secretCenter.providers = asArray(payload?.providers);
  state.secretCenter.references = asArray(payload?.references);
  state.secretCenter.runtimeBindings = asArray(payload?.runtimeBindings);
  state.secretCenter.error = payload?.error || null;
}

async function loadDnsPolicyCenter() {
  try {
    const [effectivePayload, policiesPayload] = await Promise.all([
      fetchJson('/internal/v1/dns/policies/effective'),
      fetchJson('/internal/v1/dns/policies')
    ]);
    return {
      policy: effectivePayload.policy || null,
      policies: asArray(policiesPayload.policies),
      error: null
    };
  } catch (error) {
    return { policy: null, policies: [], error: error.message };
  }
}

async function loadDnsReverseProxyRoutes() {
  try {
    const payload = await fetchJson('/internal/v1/dns/reverse-proxy/routes');
    return { routes: asArray(payload.routes), error: null };
  } catch (error) {
    return { routes: [], error: error.message };
  }
}

async function loadGatewayRuntimeConfig() {
  try {
    const payload = await fetchJson('/internal/v1/config-center/gateway-runtime-config');
    return { config: payload.config || null, error: null };
  } catch (error) {
    return { config: null, error: error.message };
  }
}

function applyGatewayRuntimeConfig(config) {
  state.dnsCenter.gatewayRuntimeConfig = config || null;
  const backend = config?.backend || config?.gatewayApplyBackend;
  if (backend === 'host-nginx' || backend === 'k8s') {
    state.dnsCenter.gatewayBackend = backend;
  }
}

async function loadAppCenterApps() {
  try {
    const payload = await fetchJson('/internal/v1/app-center/apps');
    if (!Array.isArray(payload?.apps)) throw new Error('AppCenter API returned an invalid apps list');
    return { apps: payload.apps, error: null };
  } catch (error) {
    return { apps: [], error: error.message };
  }
}

async function loadAppOnboardingTemplates() {
  try {
    const payload = await fetchJson('/internal/v1/app-center/onboarding/defaults');
    return { templates: asArray(payload.templates), error: null };
  } catch (error) {
    return { templates: [], error: error.message };
  }
}

async function loadLauncherServiceVipSmokes() {
  try {
    const dashboard = await fetchJson('/internal/v1/admin/dashboard?limit=1');
    return { smokes: asArray(dashboard.launcherServiceVipSmokes), error: null };
  } catch (error) {
    return { smokes: [], error: error.message };
  }
}

async function loadAppOnboardingDefaults(input) {
  try {
    const payload = await fetchJson('/internal/v1/app-center/onboarding/defaults', {
      method: 'POST',
      body: input || {}
    });
    return { defaults: payload.defaults || null, error: null };
  } catch (error) {
    return { defaults: null, error: error.message };
  }
}

function selectedSiteFromOverseaOverview() {
  if (state.deploymentKind !== 'oversea') return null;
  if (state.siteDraft?.kind === 'oversea' && state.selectedSiteId === state.siteDraft.siteId) {
    return state.selectedSiteId;
  }
  const sites = asArray(state.overseaOverview?.sites);
  if (!sites.length) return null;
  if (state.selectedSiteId && sites.some((site) => site.siteId === state.selectedSiteId)) {
    return state.selectedSiteId;
  }
  return sites[0].siteId || null;
}

async function refreshPipelineDetail(planId) {
  const previousPlanId = state.selectedPlanId;
  state.selectedPlanId = planId;
  if (previousPlanId && previousPlanId !== planId) {
    state.selectedAction = null;
    state.actionFeedback = null;
    closeEvidenceDrawer();
  }
  renderPipelineSelection();
  try {
    const payload = await fetchJson(`/internal/v1/admin/site-slots/pipelines/${encodeURIComponent(planId)}`);
    const pipeline = payload.pipeline;
    state.selectedSiteId = pipeline?.summary?.siteId || state.selectedSiteId;
    if (state.deploymentKind !== 'internal') {
      state.deploymentKind = pipeline?.summary?.kind === 'domestic' ? 'domestic' : pipeline?.summary?.kind === 'oversea' ? 'oversea' : state.deploymentKind;
    }
    state.mihomoReachability = null;
    state.mihomoReachabilitySiteId = pipeline?.summary?.kind === 'oversea' ? pipeline.summary.siteId : null;
    state.mihomoReachabilityError = null;
    renderPipelineDetail(pipeline);
    consumePendingEvidenceFocus(pipeline);
    void refreshMihomoReachabilityForPipeline(pipeline);
    return pipeline;
  } catch (error) {
    pipelineSummary.textContent = error.message;
    pipelineStepper.innerHTML = '';
    pipelineActions.innerHTML = '';
    pipelineTimeline.innerHTML = '';
    return null;
  }
}

async function refreshMihomoReachabilityForPipeline(pipeline) {
  const summary = pipeline?.summary || null;
  if (!summary || summary.kind !== 'oversea' || !summary.siteId) return;
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/mihomo/sites/${encodeURIComponent(summary.siteId)}/reachability`);
    if (state.selectedPlanId !== summary.planId || state.currentPipeline?.summary?.siteId !== summary.siteId) return;
    state.mihomoReachability = payload.reachability || null;
    state.mihomoReachabilitySiteId = summary.siteId;
    state.mihomoReachabilityError = null;
  } catch (error) {
    if (state.selectedPlanId !== summary.planId || state.currentPipeline?.summary?.siteId !== summary.siteId) return;
    state.mihomoReachability = null;
    state.mihomoReachabilitySiteId = summary.siteId;
    state.mihomoReachabilityError = error.message;
  }
  renderCurrentPipelineSummary();
}

async function loadSshProfiles() {
  try {
    const payload = await fetchJson('/internal/v1/config-center/site-slot-ssh-profiles');
    if (
      state.sshProfileFeedback?.kind === 'error'
      && state.sshProfileFeedback.message.startsWith('SSH profiles unavailable:')
    ) {
      state.sshProfileFeedback = null;
    }
    return payload;
  } catch (error) {
    if (!state.sshProfileFeedback) {
      state.sshProfileFeedback = {
        kind: 'error',
        message: `SSH profiles unavailable: ${error.message}`
      };
    }
    return { profiles: [] };
  }
}

async function loadUserCenterOverview() {
  try {
    const [usersPayload, rolesPayload, entitlementPayload, systemSubscriptionsPayload] = await Promise.all([
      fetchJson('/internal/v1/user-center/users'),
      fetchJson('/internal/v1/user-center/roles'),
      fetchJson('/internal/v1/user-center/oversea-entitlements'),
      fetchJson('/internal/v1/user-center/system-subscriptions')
        .catch((error) => ({ catalog: null, error: error.message }))
    ]);
    return {
      users: asArray(usersPayload.users),
      roles: asArray(rolesPayload.roles),
      overseaEntitlements: asArray(entitlementPayload.entitlements),
      systemSubscriptions: systemSubscriptionsPayload.catalog || null,
      systemSubscriptionsError: systemSubscriptionsPayload.error || null,
      error: null
    };
  } catch (error) {
    return {
      users: [],
      roles: [],
      overseaEntitlements: [],
      systemSubscriptions: null,
      systemSubscriptionsError: null,
      error: error.message
    };
  }
}

async function loadSdkGatewayManifest() {
  try {
    const payload = await fetchJson('/internal/v1/sdk/gateway/manifest');
    return { gateway: payload.gateway || null, error: null };
  } catch (error) {
    return { gateway: null, error: error.message };
  }
}

async function saveAwxProvider() {
  if (state.awxProviderBusy) return;
  const tokenForAction = blankToNull(awxProviderToken.value);
  state.awxProviderBusy = true;
  state.awxProviderFeedback = { kind: 'info', message: 'Saving AWX provider' };
  state.awxProviderCheck = null;
  renderAwxProviderFeedback();
  renderAwxProviderSaveState();
  renderAwxProviderCheck();
  try {
    const payload = await fetchJson('/internal/v1/config-center/awx-providers', {
      method: 'POST',
      body: awxProviderFormPayload()
    });
    const saved = payload.provider;
    if (tokenForAction) state.awxActionDraft.token = tokenForAction;
    state.selectedAwxProviderId = saved?.providerId || null;
    state.awxProviderFeedback = {
      kind: 'success',
      message: saved ? `Saved ${saved.name} / ${saved.defaultKind}` : 'Saved AWX provider'
    };
    const dashboard = await fetchJson('/internal/v1/admin/dashboard');
    state.dashboard = dashboard;
    state.awxProviders = asArray(dashboard.awxProviders);
    renderAdminDashboard(dashboard);
    if (saved) fillAwxProviderForm(saved);
  } catch (error) {
    state.awxProviderFeedback = { kind: 'error', message: error.message };
    renderAwxProviderFeedback();
  } finally {
    state.awxProviderBusy = false;
    renderAwxProviderSaveState();
  }
}

async function checkAwxProviderFromForm() {
  if (state.awxProviderCheckBusy) return;
  const providerId = blankToNull(awxProviderId.value) || state.selectedAwxProviderId;
  if (!providerId) {
    state.awxProviderFeedback = { kind: 'error', message: 'Save or select an AWX provider first' };
    renderAwxProviderFeedback();
    return;
  }
  state.awxProviderCheckBusy = true;
  state.awxProviderFeedback = { kind: 'info', message: 'Checking AWX provider' };
  renderAwxProviderFeedback();
  renderAwxProviderSaveState();
  try {
    const payload = await fetchJson(`/internal/v1/config-center/awx-providers/${encodeURIComponent(providerId)}/check`, {
      method: 'POST',
      body: awxProviderCheckPayload()
    });
    state.awxActionDraft.token = blankToNull(awxProviderToken.value) || state.awxActionDraft.token;
    state.awxProviderCheck = payload.check || null;
    const status = state.awxProviderCheck?.status || 'unknown';
    state.awxProviderFeedback = {
      kind: status === 'failed' ? 'error' : status === 'passed' ? 'success' : 'info',
      message: `AWX provider check ${status}`
    };
  } catch (error) {
    state.awxProviderCheck = null;
    state.awxProviderFeedback = { kind: 'error', message: error.message };
  } finally {
    awxProviderToken.value = '';
    state.awxProviderCheckBusy = false;
    renderAwxProviderFeedback();
    renderAwxProviderSaveState();
    renderAwxProviderCheck();
  }
}

async function saveSshProfile() {
  if (state.sshProfileBusy) return;
  state.sshProfileBusy = true;
  state.sshProfileFeedback = { kind: 'info', message: 'Saving profile' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  try {
    const payload = await fetchJson('/internal/v1/config-center/site-slot-ssh-profiles', {
      method: 'POST',
      body: sshProfileFormPayload()
    });
    const saved = payload.profile;
    state.selectedSshProfileId = saved?.profileId || null;
    state.sshProfileBootstrap = null;
    state.sshProfileShadowSetup = null;
    state.sshProfileReadiness = null;
    state.sshRuntimePolicy = null;
    state.sshProfileFeedback = {
      kind: 'success',
      message: saved ? `Saved ${saved.siteId} / ${saved.sshUser}@${saved.host || '-'}` : 'Saved profile'
    };
    if (saved) {
      state.siteDraft = null;
      state.selectedSiteId = saved.siteId || state.selectedSiteId;
      fillSshProfileForm(saved);
    }
    await refreshAdmin();
  } catch (error) {
    state.sshProfileFeedback = { kind: 'error', message: error.message };
    renderSshProfileFeedback();
  } finally {
    state.sshProfileBusy = false;
    renderSshProfileSaveState();
    renderSshProfileBootstrap();
    renderSshProfileShadowSetup();
    renderSshProfileReadiness();
  }
}

async function bootstrapSshProfile() {
  if (state.sshBootstrapBusy) return;
  const password = blankToNull(sshProfilePassword.value);
  if (!blankToNull(sshProfileSiteId.value) || !blankToNull(sshProfileHost.value)) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Site and host are required before bootstrapping SSH'
    };
    renderSshProfileFeedback();
    return;
  }
  if (!password) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Enter the one-time server password to install the Internal-managed key'
    };
    renderSshProfileFeedback();
    return;
  }
  state.sshBootstrapBusy = true;
  state.sshProfileFeedback = { kind: 'info', message: 'Bootstrapping Internal-managed SSH key' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  try {
    const payload = await fetchJson('/internal/v1/config-center/site-slot-ssh-profiles/bootstrap', {
      method: 'POST',
      body: sshProfileBootstrapPayload(password)
    });
    const saved = payload.profile;
    const bootstrap = payload.bootstrap || null;
    sshProfilePassword.value = '';
    sshProfileRotateKey.checked = false;
    state.selectedSshProfileId = saved?.profileId || null;
    state.sshProfileBootstrap = bootstrap;
    state.sshProfileShadowSetup = null;
    state.sshProfileReadiness = null;
    state.sshRuntimePolicy = null;
    state.sshProfileFeedback = bootstrapFeedback(bootstrap, saved);
    const profilePayload = await loadSshProfiles();
    state.sshProfiles = asArray(profilePayload.profiles);
    renderSshProfiles(state.sshProfiles);
    if (saved) fillSshProfileForm(saved);
  } catch (error) {
    sshProfilePassword.value = '';
    sshProfileRotateKey.checked = false;
    state.sshProfileBootstrap = null;
    state.sshProfileShadowSetup = null;
    state.sshProfileFeedback = { kind: 'error', message: error.message };
    renderSshProfileFeedback();
  } finally {
    state.sshBootstrapBusy = false;
    renderSshProfileSaveState();
    renderSshProfileBootstrap();
    renderSshProfileShadowSetup();
    renderSshProfileReadiness();
  }
}

async function refreshSshHostKey() {
  if (state.sshHostKeyBusy) return;
  if (!blankToNull(sshProfileSiteId.value) || !blankToNull(sshProfileHost.value)) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Site and host are required before refreshing host key'
    };
    renderSshProfileFeedback();
    return;
  }
  state.sshHostKeyBusy = true;
  state.sshProfileFeedback = { kind: 'info', message: 'Refreshing SSH host key pin' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  try {
    const payload = await fetchJson('/internal/v1/config-center/site-slot-ssh-profiles/bootstrap', {
      method: 'POST',
      body: sshProfileHostKeyRefreshPayload()
    });
    const saved = payload.profile;
    const bootstrap = payload.bootstrap || null;
    state.selectedSshProfileId = saved?.profileId || null;
    state.sshProfileBootstrap = bootstrap;
    state.sshProfileShadowSetup = null;
    state.sshProfileReadiness = null;
    state.sshRuntimePolicy = null;
    state.sshProfileFeedback = hostKeyRefreshFeedback(bootstrap, saved);
    const profilePayload = await loadSshProfiles();
    state.sshProfiles = asArray(profilePayload.profiles);
    renderSshProfiles(state.sshProfiles);
    if (saved) fillSshProfileForm(saved);
  } catch (error) {
    state.sshProfileBootstrap = null;
    state.sshProfileShadowSetup = null;
    state.sshProfileFeedback = { kind: 'error', message: error.message };
    renderSshProfileFeedback();
  } finally {
    state.sshHostKeyBusy = false;
    renderSshProfileSaveState();
    renderSshProfileBootstrap();
    renderSshProfileShadowSetup();
    renderSshProfileReadiness();
  }
}

async function createPlanFromSshProfile() {
  if (state.sshPlanBusy || !sshProfileId.value.trim()) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Save or select a profile before creating a plan'
    };
    renderSshProfileFeedback();
    return;
  }
  const planBody = sshProfilePlanPayload();
  const hostFailure = domesticPlanHostValidationFailure(planBody.kind, planBody.host);
  if (hostFailure) {
    state.sshProfileFeedback = { kind: 'error', message: hostFailure };
    renderSshProfileFeedback();
    return;
  }
  const networkFailure = sshProfilePlanNetworkValidationFailure(planBody.kind, planBody);
  if (networkFailure) {
    state.sshProfileFeedback = { kind: 'error', message: networkFailure };
    renderSshProfileFeedback();
    return;
  }
  state.sshPlanBusy = true;
  state.sshProfileFeedback = { kind: 'info', message: 'Creating site slot plan' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  try {
    const payload = await fetchJson('/internal/v1/site-slots/plans', {
      method: 'POST',
      body: planBody
    });
    const plan = payload.plan;
    state.selectedPlanId = plan?.planId || state.selectedPlanId;
    state.pendingEvidenceFocus = plan?.planId
      ? { planId: plan.planId, kind: 'plan', id: plan.planId }
      : null;
    const planMode = plan?.network?.mode ? ` / ${plan.network.mode}` : '';
    const bootstrap = plan?.network?.overseaSiteId ? ` via ${plan.network.overseaSiteId}` : '';
    state.sshProfileFeedback = {
      kind: 'success',
      message: plan ? `Created plan ${plan.siteId} / ${plan.status}${planMode}${bootstrap}` : 'Created plan'
    };
    await refreshAdmin();
  } catch (error) {
    state.sshProfileFeedback = { kind: 'error', message: error.message };
    renderSshProfileFeedback();
  } finally {
    state.sshPlanBusy = false;
    renderSshProfileSaveState();
  }
}

async function runOverseaShadowSetupFromSshProfile() {
  if (state.sshShadowBusy) return;
  const siteId = blankToNull(sshProfileSiteId.value);
  if (!siteId || !blankToNull(sshProfileHost.value)) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Site and host are required before Oversea shadow setup'
    };
    renderSshProfileFeedback();
    return;
  }
  if (sshProfileKind.value !== 'oversea') {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Shadow Setup is currently scoped to Oversea slots'
    };
    renderSshProfileFeedback();
    return;
  }
  state.sshShadowBusy = true;
  state.sshProfileShadowSetup = null;
  state.sshProfileFeedback = { kind: 'info', message: 'Running Oversea shadow setup' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  renderSshProfileShadowSetup();
  try {
    const payload = await fetchJson(`/internal/v1/admin/oversea/${encodeURIComponent(siteId)}/shadow-setup`, {
      method: 'POST',
      body: sshProfileShadowSetupPayload()
    });
    const setup = payload.shadowSetup || null;
    const profile = payload.profile || null;
    if (profile) {
      state.selectedSshProfileId = profile.profileId || null;
      fillSshProfileForm(profile);
    }
    state.selectedSiteId = setup?.siteId || siteId;
    state.selectedPlanId = setup?.planId || state.selectedPlanId;
    state.sshProfileShadowSetup = setup;
    state.overseaOverview = payload.oversea || state.overseaOverview;
    state.overseaOverviewError = null;
    state.pendingEvidenceFocus = setup?.reportId && setup?.planId
      ? { planId: setup.planId, kind: 'worker-report', id: setup.reportId }
      : setup?.planId
        ? { planId: setup.planId, kind: 'plan', id: setup.planId }
        : null;
    state.sshProfileFeedback = {
      kind: setup?.status === 'passed' ? 'success' : setup?.status === 'failed' || setup?.status === 'blocked' ? 'error' : 'info',
      message: setup ? `Shadow setup ${setup.status} / ${setup.reportId || setup.jobId}` : 'Shadow setup completed'
    };
    awxProviderToken.value = '';
    const [dashboard, profilePayload] = await Promise.all([
      fetchJson('/internal/v1/admin/dashboard'),
      loadSshProfiles()
    ]);
    state.dashboard = dashboard;
    state.sshProfiles = asArray(profilePayload.profiles);
    state.awxProviders = asArray(dashboard.awxProviders);
    renderAdminDashboard(dashboard);
    renderSshProfiles(state.sshProfiles);
    if (state.selectedPlanId) await refreshPipelineDetail(state.selectedPlanId);
  } catch (error) {
    state.sshProfileFeedback = { kind: 'error', message: error.message };
    renderSshProfileFeedback();
  } finally {
    state.sshShadowBusy = false;
    renderSshProfileSaveState();
    renderSshProfileShadowSetup();
  }
}

// 归档不删除任何证据：站点记录、plan 和 worker report 都保留，只是把 access
// account 置为 paused —— 用户订阅只收 active 账号，节点因此自动消失。
async function setSelectedOverseaArchived(archived) {
  if (state.overseaRecoveryBusy || state.overseaArchiveBusy) return;
  const site = selectedOverseaSite();
  if (!site) return;
  const affected = Number(site.activeAccounts || 0);
  const warning = archived
    ? `Archive ${site.siteId}?\n\nIt will be removed from every user's subscription on their next refresh${affected ? ` (${affected} active access account${affected > 1 ? 's' : ''} will be paused)` : ''}.\n\nEvidence is preserved and you can unarchive it later.`
    : `Unarchive ${site.siteId}?\n\nIts access accounts become active again and the node reappears in entitled users' subscriptions.`;
  if (!window.confirm(warning)) return;
  state.overseaArchiveBusy = true;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson(
      `/internal/v1/admin/oversea/${encodeURIComponent(site.siteId)}/${archived ? 'archive' : 'unarchive'}`,
      { method: 'POST', body: { requestedBy: 'desktop-admin', requestId: `desktop-oversea-archive-${Date.now()}` } }
    );
    state.overseaOverview = payload.overview || state.overseaOverview;
    state.overseaOverviewError = null;
    const users = asArray(payload.archive?.affectedUserIds);
    state.overseaEnsureFeedback = {
      tone: 'success',
      message: archived
        ? `${site.siteId} archived${users.length ? `; ${users.length} entitled user(s) will lose this node on next subscription refresh` : ''}.`
        : `${site.siteId} restored${users.length ? `; ${users.length} entitled user(s) regain this node` : ''}.`
    };
  } catch (error) {
    state.overseaOverviewError = error.message;
    state.overseaEnsureFeedback = { tone: 'error', message: `Archive failed: ${error.message}` };
  } finally {
    state.overseaArchiveBusy = false;
  }
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
}

async function ensureSelectedOversea() {
  if (state.overseaEnsureBusy || state.overseaRecoveryBusy) return;
  const overviewSite = selectedOverseaSite();
  const siteId = overviewSite?.siteId || state.selectedSiteId || blankToNull(sshProfileSiteId.value);
  if (!siteId) {
    state.overseaEnsureFeedback = { kind: 'error', message: 'Select or create an Oversea site first' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
    return;
  }
  state.overseaEnsureBusy = true;
  state.overseaEnsureFeedback = { kind: 'info', message: overviewSite?.status === 'installed' ? 'Syncing Oversea remote state' : 'Installing and syncing Oversea' };
  state.overseaTerminalResult = {
    status: 'running',
    command: `Install / Sync ${siteId}`,
    stdout: [
      `site: ${siteId}`,
      'starting Internal-controlled Oversea install/sync',
      'waiting for remote worker output...'
    ].join('\n'),
    stderr: ''
  };
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const runtimePayload = overseaRuntimePayloadForSite(siteId);
    const payload = await fetchJson(`/internal/v1/admin/oversea/${encodeURIComponent(siteId)}/ensure`, {
      method: 'POST',
      body: {
        executeRemote: true,
        confirmInstall: true,
        force: true,
        ...runtimePayload,
        requestedBy: 'desktop-admin',
        requestId: `desktop-oversea-ensure-${Date.now()}`
      }
    });
    state.overseaOverview = payload.oversea || state.overseaOverview;
    state.overseaOverviewError = null;
    state.overseaEnsureFeedback = ensureFeedbackFromPayload(payload.ensure);
    state.overseaTerminalResult = terminalResultFromEnsure(payload.ensure, siteId);
    const dashboard = await fetchJson('/internal/v1/admin/dashboard');
    state.dashboard = dashboard;
    const active = activePipelineForCurrentDeployment(dashboard.siteSlotPipelines || []);
    state.selectedPlanId = active?.planId || state.selectedPlanId;
    renderAdminDashboard(dashboard);
    if (state.selectedPlanId) await refreshPipelineDetail(state.selectedPlanId);
  } catch (error) {
    state.overseaEnsureFeedback = { kind: 'error', message: error.message };
    state.overseaTerminalResult = {
      status: 'failed',
      command: `Install / Sync ${siteId}`,
      stdout: '',
      stderr: error.message
    };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  } finally {
    state.overseaEnsureBusy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  }
}

async function recoverSelectedOversea(executeRecovery = false) {
  if (state.overseaRecoveryBusy || state.overseaEnsureBusy || state.overseaTerminalBusy || state.overseaArchiveBusy) return;
  const site = selectedOverseaSite();
  const host = site?.sshProfile?.host || site?.host;
  if (!site?.sshProfile?.profileId || !host || site.archived || site.status === 'archived' || site.status === 'draft') return;
  if (executeRecovery && !window.confirm(
    `检查并恢复 ${site.siteId}（${host}）？\n\n将先检查已保存目标 IP；健康节点不做变更，仅在需要时恢复或重载此节点的 Oversea 服务。其他站点、Domestic / Internal WG 和用户登录不受此操作影响。`
  )) return;
  const pending = {
    siteId: site.siteId,
    host,
    requestId: `desktop-oversea-recover-${Date.now()}`,
    result: null,
    feedback: { kind: 'info', message: `${executeRecovery ? '正在检查并恢复' : '正在只读检查'} ${site.siteId} / ${host}` }
  };
  state.overseaRecovery = pending;
  state.overseaRecoveryBusy = true;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson(`/internal/v1/admin/oversea/${encodeURIComponent(site.siteId)}/recover`, {
      method: 'POST',
      body: {
        expectedHost: host,
        executeRecovery: executeRecovery === true,
        confirmRecovery: executeRecovery === true,
        requestedBy: 'desktop-admin',
        requestId: pending.requestId
      }
    });
    if (state.overseaRecovery !== pending || state.selectedSiteId !== site.siteId) return;
    const current = selectedOverseaSite();
    if ((current?.sshProfile?.host || current?.host) !== host) {
      pending.feedback = { kind: 'error', message: '已保存目标 IP 已改变，请刷新 Profile 后重新检查。' };
      return;
    }
    const recovery = payload.recovery;
    const earlyBlocked = recovery?.status === 'blocked' && recovery.changed !== true && recovery.host == null;
    if (!recovery || recovery.siteId !== site.siteId || (!earlyBlocked && recovery.host !== host)) {
      pending.feedback = { kind: 'error', message: '恢复结果与请求目标不匹配，请刷新后重新检查。' };
      return;
    }
    pending.result = recovery;
    pending.feedback = {
      kind: recovery.status === 'healthy' || recovery.status === 'recovered' ? 'success' : recovery.status === 'ready' ? 'info' : 'error',
      message: recovery.status === 'healthy' ? '目标节点本机健康检查通过，未做变更。'
        : recovery.status === 'recovered' ? '服务恢复及本机检查已通过，请刷新订阅并验证联网。'
          : recovery.status === 'ready' ? '只读检查完成，可执行检查并恢复。'
            : `恢复${recovery.status === 'blocked' ? '受阻' : '失败'}，请查看下方检查结果。`
    };
    state.overseaOverview = payload.oversea || state.overseaOverview;
    state.overseaOverviewError = null;
  } catch (error) {
    if (state.overseaRecovery === pending && state.selectedSiteId === site.siteId) {
      const uncertainExecution = executeRecovery && /timeout|timed out|504|network|invalid JSON|超时|网络/i.test(error.message);
      pending.feedback = {
        kind: 'error',
        message: uncertainExecution
          ? `${error.message}。请求可能仍在服务器执行，未自动重试。请先查看该站点历史报告，再决定是否重试（${pending.requestId}）。`
          : error.message
      };
    }
  } finally {
    state.overseaRecoveryBusy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  }
}

function terminalResultFromEnsure(ensure, siteId) {
  if (!ensure) {
    return {
      status: 'failed',
      command: `Install / Sync ${siteId}`,
      stdout: '',
      stderr: 'Install / Sync response missing'
    };
  }
  const workerRun = ensure.workerRun || null;
  const workerSummary = summarizeWorkerRunStdout(workerRun?.stdout);
  const workerDiagnosis = workerDiagnosisFromStdout(workerRun?.stdout);
  const steps = asArray(ensure.steps)
    .map((step) => `${step.stepId || 'step'}: ${step.status || 'unknown'}${step.objectId ? ` / ${step.objectId}` : ''}`)
    .join('\n');
  const blocked = asArray(ensure.blockedReasons).filter(Boolean).join('\n');
  const status = ensure.status === 'installed' || ensure.status === 'passed' ? 'passed' : ensure.status || workerRun?.status || 'unknown';
  return {
    status,
    exitCode: workerRun?.exitCode ?? null,
    command: `Install / Sync ${siteId}`,
    stdout: [
      `ensure: ${ensure.status || 'unknown'}`,
      ensure.reportId ? `report: ${ensure.reportId}` : '',
      steps ? `steps:\n${steps}` : '',
      workerSummary ? `worker summary:\n${workerSummary}` : '',
      workerRun?.stdout && !workerSummary ? `worker stdout:\n${workerRun.stdout}` : ''
    ].filter(Boolean).join('\n\n'),
    stderr: [
      blocked ? `blocked / failure:\n${blocked}` : '',
      workerDiagnosis ? `diagnosis: ${workerDiagnosis.category} / ${workerDiagnosis.summary}` : '',
      !workerDiagnosis && workerRun?.diagnosis ? `diagnosis: ${workerRun.diagnosis.category} / ${workerRun.diagnosis.summary}` : '',
      workerRun?.stderr ? `worker stderr:\n${workerRun.stderr}` : ''
    ].filter(Boolean).join('\n\n'),
    diagnosis: workerDiagnosis || workerRun?.diagnosis || null
  };
}

function summarizeWorkerRunStdout(stdout) {
  const parsed = parseLooseJson(stdout);
  if (!parsed || typeof parsed !== 'object') return null;
  const stepReports = asArray(parsed.stepReports);
  const failed = stepReports.find((step) => step.status === 'failed');
  const blockedCount = stepReports.filter((step) => step.status === 'blocked').length;
  const passedCount = stepReports.filter((step) => step.status === 'passed').length;
  const failureEvidence = parseLooseJson(failed?.stdout);
  const diagnosis = failureEvidence?.executionResult?.diagnosis || null;
  return [
    parsed.reportId ? `report: ${parsed.reportId}` : '',
    `status: ${parsed.status || 'unknown'}`,
    `steps: ${passedCount} passed / ${failed ? 1 : 0} failed / ${blockedCount} not executed`,
    failed ? `failed: ${failed.sourceId || failed.stepId} / ${failed.stderr || 'remote step failed'}` : '',
    diagnosis ? `diagnosis: ${diagnosis.category || 'unknown'} / ${diagnosis.summary || '-'}` : ''
  ].filter(Boolean).join('\n');
}

function workerDiagnosisFromStdout(stdout) {
  const parsed = parseLooseJson(stdout);
  if (!parsed || typeof parsed !== 'object') return null;
  const failed = asArray(parsed.stepReports).find((step) => step.status === 'failed');
  const evidence = parseLooseJson(failed?.stdout);
  return evidence?.executionResult?.diagnosis || null;
}

function parseLooseJson(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function runSelectedOverseaTerminal() {
  if (state.overseaTerminalBusy || state.overseaRecoveryBusy) return;
  const site = selectedOverseaSite();
  const command = (state.overseaTerminalCommand || overseaTerminalTemplates.inspect).trim();
  if (!site || !command) {
    state.overseaTerminalResult = {
      status: 'blocked',
      command,
      stdout: '',
      stderr: 'Select an Oversea node and enter a command first'
    };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
    return;
  }
  state.overseaTerminalBusy = true;
  state.overseaTerminalResult = {
    status: 'running',
    command,
    stdout: '',
    stderr: 'waiting for remote output...'
  };
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson(`/internal/v1/admin/oversea/${encodeURIComponent(site.siteId)}/terminal`, {
      method: 'POST',
      body: {
        command,
        timeoutSeconds: 300,
        confirmRemoteExecution: true,
        confirmManualCommand: true,
        requestedBy: 'desktop-admin',
        requestId: `desktop-oversea-terminal-${Date.now()}`
      }
    });
    state.overseaOverview = payload.oversea || state.overseaOverview;
    state.overseaOverviewError = null;
    state.overseaTerminalResult = payload.terminal || {
      status: 'failed',
      command,
      stdout: '',
      stderr: 'Terminal response missing'
    };
  } catch (error) {
    state.overseaTerminalResult = {
      status: 'failed',
      command,
      stdout: '',
      stderr: error.message
    };
  } finally {
    state.overseaTerminalBusy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  }
}

function ensureFeedbackFromPayload(ensure) {
  if (!ensure) return { kind: 'success', message: 'Oversea state refreshed' };
  const status = ensure.status || 'unknown';
  const report = ensure.reportId ? ` / ${ensure.reportId}` : '';
  const kind = status === 'installed' || status === 'passed' || status === 'ready-to-install' ? 'success' : status === 'blocked' || status === 'failed' ? 'error' : 'info';
  const blockers = asArray(ensure.blockedReasons).filter(Boolean).slice(0, 2).join(' / ');
  return {
    kind,
    message: blockers ? `${status}${report}: ${blockers}` : `${status}${report}`
  };
}

async function checkSshProfileReadiness(executeReadOnlyProbe = false) {
  const profileId = selectedSshProfileId();
  if (state.sshReadinessBusy || !profileId) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Save or select a profile before checking readiness'
    };
    renderSshProfileFeedback();
    return;
  }
  state.sshReadinessBusy = true;
  state.sshProfileFeedback = { kind: 'info', message: executeReadOnlyProbe ? 'Running read-only SSH probe' : 'Checking SSH profile readiness' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  try {
    const payload = await fetchJson(`/internal/v1/config-center/site-slot-ssh-profiles/${encodeURIComponent(profileId)}/readiness-probe`, {
      method: 'POST',
      body: {
        confirmReadOnlyProbe: true,
        executeReadOnlyProbe,
        requestedBy: 'desktop-admin',
        requestId: `${executeReadOnlyProbe ? 'desktop-ssh-readonly-execute' : 'desktop-ssh-readiness'}-${Date.now()}`
      }
    });
    const readiness = payload.readiness || null;
    state.sshProfileReadiness = readiness;
    state.sshRuntimePolicy = readiness?.gates?.configGate?.policy || null;
    state.sshProfileFeedback = {
      kind: readiness && (readiness.status === 'ready' || readiness.status === 'passed') ? 'success' : 'error',
      message: readiness ? `${executeReadOnlyProbe ? 'Readonly probe' : 'Readiness'} ${readiness.status}` : 'Readiness unavailable'
    };
  } catch (error) {
    state.sshProfileReadiness = null;
    state.sshRuntimePolicy = null;
    state.sshProfileFeedback = { kind: 'error', message: error.message };
  } finally {
    state.sshReadinessBusy = false;
    renderSshProfileFeedback();
    renderSshProfileSaveState();
    renderSshProfileReadiness();
  }
}

async function allowSshProfileReadonlyPolicy() {
  const profileId = selectedSshProfileId();
  if (state.sshPolicyBusy || !profileId) {
    state.sshProfileFeedback = {
      kind: 'error',
      message: 'Save or select a profile before allowing readonly probe'
    };
    renderSshProfileFeedback();
    return;
  }
  state.sshPolicyBusy = true;
  state.sshProfileFeedback = { kind: 'info', message: 'Saving runtime feature policy' };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  try {
    const payload = await fetchJson('/internal/v1/config-center/runtime-feature-policies', {
      method: 'POST',
      body: {
        featureKey: SSH_READONLY_PROBE_FEATURE_KEY,
        scopeKind: 'profile',
        scopeId: profileId,
        enabled: true,
        mode: 'readonly-execute',
        requiresApproval: true,
        reason: 'desktop-admin ssh profile readiness',
        requestedBy: 'desktop-admin',
        requestId: `desktop-runtime-feature-${Date.now()}`
      }
    });
    state.sshRuntimePolicy = payload.policy || null;
    state.sshProfileFeedback = {
      kind: 'success',
      message: state.sshRuntimePolicy ? `Policy ${state.sshRuntimePolicy.scopeKind} / ${state.sshRuntimePolicy.mode}` : 'Policy saved'
    };
    await checkSshProfileReadiness();
  } catch (error) {
    state.sshProfileFeedback = { kind: 'error', message: error.message };
  } finally {
    state.sshPolicyBusy = false;
    renderSshProfileFeedback();
    renderSshProfileSaveState();
  }
}

function sshProfileFormPayload() {
  const kind = sshProfileKind.value === 'domestic' ? 'domestic' : 'oversea';
  const runtimePayload = kind === 'oversea' ? overseaRuntimeFormPayload() : {};
  return {
    profileId: blankToNull(sshProfileId.value),
    siteId: blankToNull(sshProfileSiteId.value),
    kind,
    host: blankToNull(sshProfileHost.value),
    sshUser: blankToNull(sshProfileUser.value) || 'root',
    sshPort: positiveNumberOrNull(sshProfilePort.value) || 22,
    identityFile: blankToNull(sshProfileIdentity.value),
    knownHostsFile: blankToNull(sshProfileKnownHosts.value),
    sshConfigFile: blankToNull(sshProfileConfigFile.value),
    hostKeyAlias: blankToNull(sshProfileHostKeyAlias.value),
    strictHostKeyChecking: sshProfileStrict.value,
    connectTimeoutSeconds: positiveNumberOrNull(sshProfileTimeout.value) || 30,
    batchMode: sshProfileBatchMode.value,
    status: 'active',
    ...runtimePayload,
    requestedBy: 'desktop-admin',
    requestId: `desktop-ssh-profile-${Date.now()}`
  };
}

function sshProfilePlanPayload() {
  const profileId = blankToNull(sshProfileId.value);
  const savedProfile = profileId
    ? asArray(state.sshProfiles).find((profile) => profile.profileId === profileId) || null
    : null;
  const kind = (savedProfile?.kind || sshProfileKind.value) === 'domestic' ? 'domestic' : 'oversea';
  const networkInput = sshProfilePlanNetworkInput(kind);
  const formHost = blankToNull(sshProfileHost.value);
  const savedHost = blankToNull(savedProfile?.host);
  const host = kind === 'domestic' && domesticPlanHostValidationFailure(kind, formHost)
    ? savedHost || formHost
    : formHost || savedHost;
  const sshUser = blankToNull(sshProfileUser.value) || savedProfile?.sshUser || 'root';
  const sshPort = positiveNumberOrNull(sshProfilePort.value) || savedProfile?.sshPort || 22;
  const overseaRuntime = kind === 'oversea' ? overseaRuntimeFormPayload() : {};
  return {
    siteId: blankToNull(sshProfileSiteId.value) || savedProfile?.siteId || null,
    kind,
    sshProfileId: profileId,
    host,
    sshUser,
    sshPort,
    rootAccess: sshUser === 'root',
    hasDocker: true,
    ...networkInput,
    ...overseaRuntime,
    createdBy: 'desktop-admin',
    requestId: `desktop-site-slot-plan-${Date.now()}`
  };
}

function overseaRuntimeFormPayload() {
  return {
    bandwidth: {
      mode: sshProfileBandwidthMode?.value === 'unlimited' ? 'unlimited' : 'limited',
      upMbps: positiveNumberOrNull(sshProfileBandwidthUp?.value) || 30,
      downMbps: positiveNumberOrNull(sshProfileBandwidthDown?.value) || 30
    },
    serverPorts: blankToNull(sshProfileHy2Ports?.value) || '51288',
    exportPort: positiveNumberOrNull(sshProfileHealthPort?.value) || 3434,
    workerInternalBaseUrl: workerInternalBaseUrl(),
    overseaCallbackBaseUrl: overseaCallbackBaseUrlFromForm()
  };
}

function overseaRuntimePayloadForSite(siteId) {
  if (sshProfileKind.value === 'oversea' && blankToNull(sshProfileSiteId.value) === siteId) {
    return overseaRuntimeFormPayload();
  }
  const runtime = overseaRuntimeForSiteId(siteId);
  return {
    bandwidth: runtime.bandwidth,
    serverPorts: runtime.serverPorts,
    exportPort: runtime.exportPort,
    workerInternalBaseUrl: normalizeWorkerBaseValue(runtime.workerInternalBaseUrl) || defaultWorkerInternalBaseUrl(),
    overseaCallbackBaseUrl: runtime.overseaCallbackBaseUrl || null
  };
}

function domesticPlanHostValidationFailure(kind, host) {
  if (kind !== 'domestic') return null;
  const normalized = normalizedPlanHost(host);
  if (!normalized) return 'Domestic plan needs the real public host or IP from SSH Access';
  if (isPlaceholderDomesticPlanHost(normalized)) {
    return `Domestic host "${host}" is a placeholder; enter the real public IP or DNS name`;
  }
  return null;
}

function normalizedPlanHost(host) {
  const value = String(host || '').trim();
  if (!value) return null;
  const withoutScheme = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const authority = withoutScheme.split('/')[0] || withoutScheme;
  const withoutUserInfo = authority.includes('@') ? authority.split('@').pop() || authority : authority;
  if (withoutUserInfo.startsWith('[')) return withoutUserInfo.slice(1, withoutUserInfo.indexOf(']')).toLowerCase();
  return withoutUserInfo.replace(/:\d+$/, '').toLowerCase();
}

function isPlaceholderDomesticPlanHost(host) {
  return (host.startsWith('<') && host.endsWith('>'))
    || host === 'host'
    || host === 'localhost'
    || host === '0.0.0.0'
    || host === '::1'
    || host.startsWith('127.')
    || host.endsWith('.localhost')
    || host.endsWith('.invalid')
    || host.endsWith('.test')
    || host.endsWith('.example.com')
    || host.endsWith('.example.net')
    || host.endsWith('.example.org');
}

function domesticEndpointBlockedReason(endpoint) {
  const value = String(endpoint || '').trim();
  if (!value) return 'Domestic public endpoint is missing';
  const host = normalizedPlanHost(value);
  if (!host) return `Domestic public endpoint is invalid: ${value}`;
  if (isPlaceholderDomesticPlanHost(host)) {
    return `Domestic public endpoint is a placeholder: ${value}`;
  }
  return null;
}

function domesticBootstrapOverseaSite() {
  return domesticBootstrapOverseaSites()[0] || null;
}

function domesticBootstrapOverseaSites() {
  const sites = asArray(state.overseaOverview?.sites);
  const usableStatuses = ['installed', 'passed', 'running', 'ready'];
  const candidates = [
    ...sites.filter((site) => usableStatuses.includes(site.status)),
    ...sites.filter((site) => site.sshProfile?.profileId && site.host)
  ];
  return candidates.filter((site, index) => (
    Boolean(site?.siteId)
    && candidates.findIndex((candidate) => candidate?.siteId === site.siteId) === index
  ));
}

function buildSshProfilePlanNetworkInput(kind, mode, overseaSiteId, overseaSites) {
  if (kind !== 'domestic' || mode !== 'oversea-assisted') {
    return {
      hasOutboundInternet: true,
      overseaSiteId: null,
      overseaHost: null
    };
  }
  const sites = Array.isArray(overseaSites) ? overseaSites : [];
  const bootstrap = sites.find((site) => site?.siteId === overseaSiteId) || null;
  return {
    hasOutboundInternet: false,
    overseaSiteId: bootstrap?.siteId || null,
    overseaHost: bootstrap?.host || null
  };
}

function sshProfilePlanNetworkMode(kind) {
  if (kind !== 'domestic') return 'direct';
  return sshProfileDomesticNetworkMode.value === 'oversea-assisted'
    ? 'oversea-assisted'
    : 'direct';
}

function sshProfilePlanNetworkInput(kind) {
  return buildSshProfilePlanNetworkInput(
    kind,
    sshProfilePlanNetworkMode(kind),
    blankToNull(sshProfileDomesticOverseaSite.value),
    domesticBootstrapOverseaSites()
  );
}

function sshProfilePlanNetworkValidationFailure(
  kind,
  networkInput,
  mode = sshProfilePlanNetworkMode(kind)
) {
  if (
    kind === 'domestic'
    && mode === 'oversea-assisted'
    && !networkInput?.overseaSiteId
  ) {
    return 'Select an available Oversea bootstrap site for the assisted Domestic plan';
  }
  return null;
}

function syncSshProfilePlanNetworkFields(options = {}) {
  const reset = options.reset === true;
  const domestic = sshProfileKind.value === 'domestic';
  const previousSiteId = reset ? '' : blankToNull(sshProfileDomesticOverseaSite.value);
  if (reset) sshProfileDomesticNetworkMode.value = 'direct';

  const sites = domesticBootstrapOverseaSites();
  sshProfileDomesticOverseaSite.innerHTML = [
    '<option value="">Select Oversea site</option>',
    ...sites.map((site) => {
      const detail = [site.siteId, site.host, site.status].filter(Boolean).join(' / ');
      return `<option value="${escapeHtml(site.siteId)}">${escapeHtml(detail)}</option>`;
    })
  ].join('');
  sshProfileDomesticOverseaSite.value = previousSiteId
    && sites.some((site) => site.siteId === previousSiteId)
    ? previousSiteId
    : '';

  sshProfileDomesticNetworkModeField.hidden = !domestic;
  sshProfileDomesticOverseaSiteField.hidden = !domestic
    || sshProfileDomesticNetworkMode.value !== 'oversea-assisted';
}

function sshProfileShadowSetupPayload() {
  const provider = activeAwxProviderForKind('oversea');
  return {
    sshProfileId: blankToNull(sshProfileId.value),
    host: blankToNull(sshProfileHost.value),
    sshUser: blankToNull(sshProfileUser.value) || 'root',
    sshPort: positiveNumberOrNull(sshProfilePort.value) || 22,
    identityFile: blankToNull(sshProfileIdentity.value),
    knownHostsFile: blankToNull(sshProfileKnownHosts.value),
    sshConfigFile: blankToNull(sshProfileConfigFile.value),
    hostKeyAlias: blankToNull(sshProfileHostKeyAlias.value) || blankToNull(sshProfileSiteId.value),
    strictHostKeyChecking: sshProfileStrict.value,
    connectTimeoutSeconds: positiveNumberOrNull(sshProfileTimeout.value) || 30,
    batchMode: sshProfileBatchMode.value,
    awxProviderId: blankToNull(awxProviderId.value) || state.selectedAwxProviderId || provider?.providerId || null,
    awxToken: blankToNull(awxProviderToken.value),
    awxRequestTimeoutSeconds: positiveNumberOrNull(awxProviderTimeout.value) || 30,
    ...overseaRuntimeFormPayload(),
    requestedBy: 'desktop-admin',
    requestId: `desktop-oversea-shadow-setup-${Date.now()}`
  };
}

function sshProfileBootstrapPayload(password) {
  const kind = sshProfileKind.value === 'domestic' ? 'domestic' : 'oversea';
  const runtimePayload = kind === 'oversea' ? overseaRuntimeFormPayload() : {};
  return {
    profileId: blankToNull(sshProfileId.value),
    siteId: blankToNull(sshProfileSiteId.value),
    kind,
    host: blankToNull(sshProfileHost.value),
    sshUser: blankToNull(sshProfileUser.value) || 'root',
    sshPort: positiveNumberOrNull(sshProfilePort.value) || 22,
    password,
    hostKeyAlias: blankToNull(sshProfileHostKeyAlias.value),
    connectTimeoutSeconds: positiveNumberOrNull(sshProfileTimeout.value) || 30,
    ...runtimePayload,
    rotateKey: sshProfileRotateKey.checked,
    scanHostKey: true,
    executeBootstrap: true,
    confirmBootstrap: true,
    requestedBy: 'desktop-admin',
    requestId: `desktop-ssh-bootstrap-${Date.now()}`
  };
}

function sshProfileHostKeyRefreshPayload() {
  const kind = sshProfileKind.value === 'domestic' ? 'domestic' : 'oversea';
  const runtimePayload = kind === 'oversea' ? overseaRuntimeFormPayload() : {};
  return {
    profileId: blankToNull(sshProfileId.value),
    siteId: blankToNull(sshProfileSiteId.value),
    kind,
    host: blankToNull(sshProfileHost.value),
    sshUser: blankToNull(sshProfileUser.value) || 'root',
    sshPort: positiveNumberOrNull(sshProfilePort.value) || 22,
    hostKeyAlias: blankToNull(sshProfileHostKeyAlias.value) || blankToNull(sshProfileSiteId.value),
    connectTimeoutSeconds: positiveNumberOrNull(sshProfileTimeout.value) || 30,
    ...runtimePayload,
    rotateKey: false,
    scanHostKey: true,
    executeBootstrap: false,
    confirmBootstrap: false,
    requestedBy: 'desktop-admin',
    requestId: `desktop-ssh-host-key-refresh-${Date.now()}`
  };
}

function bootstrapFeedback(bootstrap, profile) {
  if (!bootstrap) return { kind: 'error', message: 'Bootstrap returned no result' };
  const target = profile ? `${profile.siteId} / ${profile.sshUser}@${profile.host || '-'}` : bootstrap.siteId || 'profile';
  if (bootstrap.status === 'passed') {
    return { kind: 'success', message: `Installed Internal-managed SSH key for ${target}` };
  }
  if (bootstrap.status === 'failed') {
    return { kind: 'error', message: `Bootstrap failed for ${target}` };
  }
  if (bootstrap.status === 'blocked') {
    return { kind: 'info', message: `Profile and key prepared for ${target}; bootstrap gate is blocked` };
  }
  return { kind: 'info', message: `Profile and key prepared for ${target}` };
}

function hostKeyRefreshFeedback(bootstrap, profile) {
  if (!bootstrap) return { kind: 'error', message: 'Host key refresh returned no result' };
  const target = profile ? `${profile.siteId} / ${profile.host || '-'}` : bootstrap.siteId || 'profile';
  const knownHosts = bootstrap.knownHosts || {};
  if (knownHosts.status === 'passed') {
    return {
      kind: 'success',
      message: `Pinned SSH host key for ${target}; rerun Inspect`
    };
  }
  return {
    kind: 'error',
    message: `Could not scan SSH host key for ${target}`
  };
}

function awxProviderFormPayload() {
  return {
    providerId: blankToNull(awxProviderId.value),
    name: blankToNull(awxProviderName.value),
    status: awxProviderStatus.value === 'paused' ? 'paused' : 'active',
    defaultKind: awxProviderKind.value === 'domestic' || awxProviderKind.value === 'all' ? awxProviderKind.value : 'oversea',
    baseUrl: blankToNull(awxProviderBaseUrl.value),
    organization: blankToNull(awxProviderOrganization.value) || 'MX Internal',
    project: blankToNull(awxProviderProject.value) || 'mx-launcher-site-slots',
    inventoryPrefix: blankToNull(awxProviderInventoryPrefix.value) || 'mx',
    credentialPrefix: blankToNull(awxProviderCredentialPrefix.value) || 'mx',
    jobTemplatePrefix: blankToNull(awxProviderTemplatePrefix.value) || 'mx-site-slot',
    verifyTls: awxProviderVerifyTls.checked,
    requestTimeoutSeconds: positiveNumberOrNull(awxProviderTimeout.value) || 30,
    requestedBy: 'desktop-admin',
    requestId: `desktop-awx-provider-${Date.now()}`
  };
}

function awxProviderCheckPayload() {
  return {
    kind: awxProviderKind.value === 'domestic' ? 'domestic' : 'oversea',
    token: blankToNull(awxProviderToken.value),
    requestTimeoutSeconds: positiveNumberOrNull(awxProviderTimeout.value) || 30,
    requestedBy: 'desktop-admin',
    requestId: `desktop-awx-provider-check-${Date.now()}`
  };
}

function renderAwxProviders(providers) {
  const items = asArray(providers);
  awxProviderCount.textContent = String(items.length);
  renderAwxProviderFeedback();
  renderAwxProviderSaveState();
  renderAwxProviderCheck();
  if (!items.length) {
    awxProviderList.innerHTML = '<div class="empty-state">No AWX providers</div>';
    return;
  }
  awxProviderList.innerHTML = items.map((provider) => `
    <button
      class="awx-provider-item ${provider.providerId === state.selectedAwxProviderId ? 'is-selected' : ''}"
      type="button"
      data-provider-id="${escapeHtml(provider.providerId)}"
    >
      <span class="ssh-profile-head">
        <strong>${escapeHtml(provider.name || provider.providerId)}</strong>
        <span class="profile-status" data-status="${escapeHtml(provider.status)}">${escapeHtml(provider.status)}</span>
      </span>
      <span class="ssh-profile-target">
        <span>${escapeHtml(provider.defaultKind)} / ${escapeHtml(provider.organization || '-')}</span>
        <span>${escapeHtml(provider.baseUrl || 'config-only')}</span>
      </span>
      <dl class="awx-provider-meta">
        <div>
          <dt>Inventory</dt>
          <dd>${escapeHtml(`${provider.inventoryPrefix || 'mx'}-${provider.environment || 'env'}-${provider.defaultKind || 'kind'}`)}</dd>
        </div>
        <div>
          <dt>Template</dt>
          <dd>${escapeHtml(`${provider.jobTemplatePrefix || 'mx-site-slot'}-${provider.defaultKind || 'kind'}-worker-v1`)}</dd>
        </div>
        <div>
          <dt>Project</dt>
          <dd>${escapeHtml(provider.project || '-')}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd>${formatTime(provider.updatedAt)}</dd>
        </div>
      </dl>
      ${provider.warnings && provider.warnings.length ? `<span class="awx-provider-warning">${escapeHtml(provider.warnings[0])}</span>` : ''}
    </button>
  `).join('');
  for (const item of awxProviderList.querySelectorAll('.awx-provider-item')) {
    item.addEventListener('click', () => {
      const provider = items.find((candidate) => candidate.providerId === item.dataset.providerId);
      if (!provider) return;
      state.selectedAwxProviderId = provider.providerId;
      state.awxProviderFeedback = null;
      state.awxProviderCheck = null;
      fillAwxProviderForm(provider);
      renderAwxProviders(state.awxProviders);
      renderInspector();
    });
  }
}

function fillAwxProviderForm(provider) {
  awxProviderId.value = provider.providerId || '';
  awxProviderName.value = provider.name || '';
  awxProviderStatus.value = provider.status === 'paused' ? 'paused' : 'active';
  awxProviderKind.value = provider.defaultKind === 'domestic' || provider.defaultKind === 'all' ? provider.defaultKind : 'oversea';
  awxProviderBaseUrl.value = provider.baseUrl || '';
  awxProviderOrganization.value = provider.organization || 'MX Internal';
  awxProviderProject.value = provider.project || 'mx-launcher-site-slots';
  awxProviderInventoryPrefix.value = provider.inventoryPrefix || 'mx';
  awxProviderCredentialPrefix.value = provider.credentialPrefix || 'mx';
  awxProviderTemplatePrefix.value = provider.jobTemplatePrefix || 'mx-site-slot';
  awxProviderVerifyTls.checked = provider.verifyTls !== false;
  awxProviderTimeout.value = String(provider.requestTimeoutSeconds || 30);
  awxProviderToken.value = '';
}

function primeAwxProviderForm(providers) {
  if (awxProviderId.value.trim() || awxProviderName.value.trim() || awxProviderBaseUrl.value.trim()) return;
  const items = asArray(providers);
  const provider = items.find((item) => item.status === 'active' && item.defaultKind === 'oversea')
    || items.find((item) => item.status === 'active')
    || items[0];
  if (provider) {
    state.selectedAwxProviderId = provider.providerId || null;
    fillAwxProviderForm(provider);
    return;
  }
  awxProviderId.value = '';
  awxProviderName.value = 'Oversea AWX Shadow';
  awxProviderStatus.value = 'active';
  awxProviderKind.value = 'oversea';
  awxProviderBaseUrl.value = '';
  awxProviderOrganization.value = 'MX Internal';
  awxProviderProject.value = 'mx-launcher-site-slots';
  awxProviderInventoryPrefix.value = 'mx';
  awxProviderCredentialPrefix.value = 'mx';
  awxProviderTemplatePrefix.value = 'mx-site-slot';
  awxProviderVerifyTls.checked = true;
  awxProviderTimeout.value = '30';
}

function renderAwxProviderFeedback() {
  const feedback = state.awxProviderFeedback;
  awxProviderFeedback.textContent = feedback?.message || '';
  if (feedback?.kind) {
    awxProviderFeedback.dataset.kind = feedback.kind === 'success' ? 'success' : feedback.kind === 'error' ? 'error' : 'info';
  } else {
    awxProviderFeedback.removeAttribute('data-kind');
  }
}

function renderAwxProviderSaveState() {
  awxProviderSave.disabled = state.awxProviderBusy || state.awxProviderCheckBusy;
  awxProviderSave.textContent = state.awxProviderBusy ? 'Saving' : 'Save Provider';
  awxProviderCheckRun.disabled = state.awxProviderBusy || state.awxProviderCheckBusy || !blankToNull(awxProviderId.value);
  awxProviderCheckRun.textContent = state.awxProviderCheckBusy ? 'Checking' : 'Check Provider';
}

function renderAwxProviderCheck() {
  const check = state.awxProviderCheck;
  if (!check) {
    awxProviderCheck.innerHTML = '';
    return;
  }
  const endpoints = asArray(check.endpoints);
  const failures = asArray(check.failures);
  const warnings = asArray(check.warnings);
  awxProviderCheck.innerHTML = `
    <section class="awx-check-card" data-status="${escapeHtml(normalizeStageStatus(check.status))}">
      <div class="ssh-bootstrap-head">
        <span>
          <strong>AWX Readonly Check</strong>
          <small>${escapeHtml(check.baseUrl || 'config-only')} / ${escapeHtml(check.targetKind || '-')}</small>
        </span>
        <span class="profile-status" data-status="${escapeHtml(check.status || 'planned')}">${escapeHtml(check.status || 'planned')}</span>
      </div>
      <dl class="awx-check-summary">
        <div>
          <dt>Organization</dt>
          <dd>${escapeHtml(check.organization || '-')}</dd>
        </div>
        <div>
          <dt>Project</dt>
          <dd>${escapeHtml(check.project || '-')}</dd>
        </div>
        <div>
          <dt>Inventory</dt>
          <dd>${escapeHtml(check.inventory || '-')}</dd>
        </div>
        <div>
          <dt>Job Template</dt>
          <dd>${escapeHtml(check.jobTemplate || '-')}</dd>
        </div>
      </dl>
      <div class="awx-endpoint-grid">
        ${endpoints.length ? endpoints.map((endpoint) => `
          <article data-status="${escapeHtml(normalizeStageStatus(endpoint.status))}">
            <span>${escapeHtml(endpoint.name)}</span>
            <strong>${escapeHtml(endpoint.status)}</strong>
            <small>HTTP ${escapeHtml(endpoint.httpStatus ?? '-')} / count ${escapeHtml(endpoint.count ?? '-')} / ${escapeHtml(endpoint.durationMs ?? 0)}ms</small>
            <small>${escapeHtml(endpoint.message || '-')}</small>
          </article>
        `).join('') : '<div class="empty-state">No AWX endpoint calls</div>'}
      </div>
      ${failures.length ? `<ul class="ssh-readiness-failures">${failures.map((failure) => `<li>${escapeHtml(failure)}</li>`).join('')}</ul>` : ''}
      ${warnings.length ? `<p class="awx-provider-warning">${escapeHtml(warnings[0])}</p>` : ''}
    </section>
  `;
}

function renderAwxRuntimeGates() {
  if (!awxRuntimeGates) return;
  const allEnabled = awxRuntimeGateDescriptors.every((descriptor) => runtimePolicyAllowsAwx(descriptor.featureKey));
  const feedback = state.awxRuntimePolicyFeedback;
  awxRuntimeGates.innerHTML = `
    <section class="awx-runtime-card">
      <div class="ssh-bootstrap-head">
        <span>
          <strong>AWX Runtime Gates</strong>
          <small>Config Center remote-execute policies</small>
        </span>
        <button class="secondary-button" type="button" data-awx-runtime-enable-all ${state.awxRuntimePolicyBusy || allEnabled ? 'disabled' : ''}>
          ${state.awxRuntimePolicyBusy ? 'Saving' : allEnabled ? 'Enabled' : 'Enable All'}
        </button>
      </div>
      <div class="awx-runtime-grid">
        ${awxRuntimeGateDescriptors.map((descriptor) => renderAwxRuntimeGate(descriptor)).join('')}
      </div>
      ${feedback ? `<div class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</div>` : ''}
    </section>
  `;
  const enableAll = awxRuntimeGates.querySelector('[data-awx-runtime-enable-all]');
  if (enableAll) {
    enableAll.addEventListener('click', () => {
      void saveAwxRuntimeGates(awxRuntimeGateDescriptors.map((descriptor) => descriptor.featureKey), true);
    });
  }
  for (const button of awxRuntimeGates.querySelectorAll('[data-awx-runtime-feature]')) {
    button.addEventListener('click', () => {
      const featureKey = button.dataset.awxRuntimeFeature;
      if (!featureKey) return;
      const enabled = button.dataset.nextEnabled === 'true';
      void saveAwxRuntimeGates([featureKey], enabled);
    });
  }
}

function renderAwxRuntimeGate(descriptor) {
  const policy = awxRuntimePolicyFor(descriptor.featureKey);
  const enabled = runtimePolicyAllowsAwx(descriptor.featureKey);
  const status = enabled ? 'passed' : policy ? 'blocked' : 'planned';
  const nextEnabled = !enabled;
  return `
    <article class="awx-runtime-gate" data-status="${escapeHtml(status)}">
      <span>${escapeHtml(descriptor.label)}</span>
      <strong>${escapeHtml(enabled ? 'remote-execute' : policy?.mode || 'disabled')}</strong>
      <small>${escapeHtml(policy?.policyId || descriptor.envKey)}</small>
      <button
        class="secondary-button"
        type="button"
        data-awx-runtime-feature="${escapeHtml(descriptor.featureKey)}"
        data-next-enabled="${nextEnabled ? 'true' : 'false'}"
        ${state.awxRuntimePolicyBusy ? 'disabled' : ''}
      >${enabled ? 'Disable' : 'Enable'}</button>
    </article>
  `;
}

function awxRuntimePolicyFor(featureKey) {
  return asArray(state.awxRuntimePolicies)
    .find((policy) => policy.featureKey === featureKey && policy.scopeKind === 'global')
    || asArray(state.awxRuntimePolicies).find((policy) => policy.featureKey === featureKey)
    || null;
}

function runtimePolicyAllowsAwx(featureKey) {
  const policy = awxRuntimePolicyFor(featureKey);
  if (!policy || !policy.enabled || policy.mode !== 'remote-execute') return false;
  return !policy.expiresAt || Date.parse(policy.expiresAt) > Date.now();
}

async function saveAwxRuntimeGates(featureKeys, enabled) {
  if (state.awxRuntimePolicyBusy) return;
  state.awxRuntimePolicyBusy = true;
  state.awxRuntimePolicyFeedback = {
    kind: 'info',
    message: enabled ? 'Enabling AWX runtime gates' : 'Disabling AWX runtime gate'
  };
  renderAwxRuntimeGates();
  try {
    await Promise.all(featureKeys.map((featureKey) => fetchJson('/internal/v1/config-center/runtime-feature-policies', {
      method: 'POST',
      body: {
        featureKey,
        scopeKind: 'global',
        scopeId: null,
        enabled,
        mode: enabled ? 'remote-execute' : 'disabled',
        requiresApproval: true,
        reason: 'desktop-admin awx runtime gate',
        requestedBy: 'desktop-admin',
        requestId: `desktop-awx-runtime-${Date.now()}`
      }
    })));
    state.awxRuntimePolicyFeedback = {
      kind: 'success',
      message: enabled ? 'AWX runtime gates enabled' : 'AWX runtime gate disabled'
    };
    const dashboard = await fetchJson('/internal/v1/admin/dashboard');
    state.dashboard = dashboard;
    renderAdminDashboard(dashboard);
  } catch (error) {
    state.awxRuntimePolicyFeedback = { kind: 'error', message: error.message };
    renderAwxRuntimeGates();
  } finally {
    state.awxRuntimePolicyBusy = false;
    renderAwxRuntimeGates();
  }
}

async function refreshUserCenterPanels() {
  const payload = await loadUserCenterOverview();
  state.userCenter.users = asArray(payload.users);
  state.userCenter.roles = asArray(payload.roles);
  state.userCenter.overseaEntitlements = asArray(payload.overseaEntitlements);
  state.userCenter.systemSubscriptions = payload.systemSubscriptions || null;
  if (payload.error) state.userCenter.feedback = { kind: 'error', message: payload.error };
  else if (payload.systemSubscriptionsError) {
    state.userCenter.feedback = { kind: 'warning', message: `System subscriptions unavailable: ${payload.systemSubscriptionsError}` };
  }
  renderFoundationGrid(state.dashboard?.overview || {});
  renderUserEditorDrawer();
}

function renderUserCenterSurfaces() {
  renderFoundationGrid(state.dashboard?.overview || {});
  renderUserEditorDrawer();
}

function rerenderUserCenterDropdownContext() {
  if (state.adminMenu === 'internal' && state.adminSection === 'foundations' && state.adminSubsection === 'user-center') {
    renderUserCenterSurfaces();
  } else if (state.userCenter.drawer) {
    renderUserEditorDrawer();
  }
}

function applyUserCenterDropdownValue(field, value) {
  if (!field) return;
  if (field.startsWith('filter:')) {
    const filterField = field.slice('filter:'.length);
    if (filterField) userCenterFilters()[filterField] = value || 'all';
    return;
  }
  if (field === 'drawer:roleId' && state.userCenter.drawer) {
    state.userCenter.drawer.draft = {
      ...(state.userCenter.drawer.draft || {}),
      roleId: value || defaultUserRoleId()
    };
    state.userCenter.feedback = null;
  }
}

function bindUserDropdownControls(root) {
  if (!root) return;
  for (const select of root.querySelectorAll('[data-user-choice-field]')) {
    select.addEventListener('change', () => {
      applyUserCenterDropdownValue(select.dataset.userChoiceField, select.value);
      rerenderUserCenterDropdownContext();
    });
  }
}

async function bootstrapUserCenterFromAdmin() {
  if (state.userCenter.busy) return;
  state.userCenter.busy = true;
  state.userCenter.feedback = { kind: 'info', message: 'Bootstrapping User Center' };
  renderUserCenterSurfaces();
  try {
    const payload = await fetchJson('/internal/v1/user-center/bootstrap', { method: 'POST', body: {} });
    state.userCenter.feedback = {
      kind: 'success',
      message: `Bootstrapped ${asArray(payload.userCenter?.users).length} users`
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.feedback = { kind: 'error', message: error.message };
    renderUserCenterSurfaces();
  } finally {
    state.userCenter.busy = false;
    renderUserCenterSurfaces();
  }
}

async function importUserCenterJsonFile(file) {
  if (!file || state.userCenter.importBusy) return;
  state.userCenter.importBusy = true;
  state.userCenter.importFeedback = { kind: 'info', message: `Importing ${file.name || 'users.json'}` };
  renderUserCenterSurfaces();
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rows = Array.isArray(parsed) ? parsed : asArray(parsed?.users);
    if (!rows.length) throw new Error('JSON must be an array or contain users[]');
    const siteIds = state.userCenter.defaultOverseaOnCreate ? overseaAuthoritySites() : [];
    const payload = await fetchJson('/internal/v1/user-center/users/import', {
      method: 'POST',
      body: {
        users: rows,
        defaultRoleIds: [defaultUserRoleId()].filter(Boolean),
        defaultOrgIds: ['org_default'],
        defaultHomeAppId: MX_H2I_PRODUCT_ID,
        defaultRegisteredByAppId: MX_H2I_PRODUCT_ID,
        defaultAllowedAppIds: [MX_H2I_PRODUCT_ID, APP_CENTER_PRODUCT_ID, 'h2o'],
        defaultOverseaSiteIds: siteIds,
        provisionOversea: siteIds.length > 0,
        requestedBy: 'desktop-admin-import',
        requestId: `desktop-user-import-${Date.now()}`
      }
    });
    const result = payload.import || {};
    state.userCenter.importFeedback = {
      kind: result.failed ? 'warning' : 'success',
      message: `Imported ${result.imported || 0}, updated ${result.updated || 0}${result.failed ? `, failed ${result.failed}` : ''}`
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.importFeedback = { kind: 'error', message: error.message };
    renderUserCenterSurfaces();
  } finally {
    state.userCenter.importBusy = false;
    renderUserCenterSurfaces();
  }
}

async function createUserFromAdmin() {
  if (state.userCenter.busy) return;
  const account = blankToNull(foundationGrid.querySelector('[data-user-field="account"]')?.value);
  const email = blankToNull(foundationGrid.querySelector('[data-user-field="email"]')?.value);
  const displayName = blankToNull(foundationGrid.querySelector('[data-user-field="displayName"]')?.value);
  const roleId = blankToNull(foundationGrid.querySelector('[data-user-field="roleId"]')?.value);
  if (!(account || email) || !displayName) {
    state.userCenter.feedback = { kind: 'error', message: 'Account or email and display name are required' };
    renderUserCenterSurfaces();
    return;
  }
  state.userCenter.busy = true;
  state.userCenter.feedback = { kind: 'info', message: 'Creating user' };
  renderUserCenterSurfaces();
  try {
    const payload = await fetchJson('/internal/v1/user-center/users', {
      method: 'POST',
      body: {
        account,
        email,
        displayName,
        roleIds: roleId ? [roleId] : [],
        orgIds: ['org_default'],
        requestId: `desktop-user-${Date.now()}`
      }
    });
    state.userCenter.feedback = {
      kind: 'success',
      message: `Created ${payload.user?.displayName || payload.user?.userId || account || email}`
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.feedback = { kind: 'error', message: error.message };
    renderUserCenterSurfaces();
  } finally {
    state.userCenter.busy = false;
    renderUserCenterSurfaces();
  }
}

function userCenterFilters() {
  if (!state.userCenter.filter) {
    state.userCenter.filter = { search: '', roleId: 'all', status: 'all' };
  }
  return state.userCenter.filter;
}

function userCenterControlRoot() {
  return userEditorDrawer && !userEditorDrawer.hidden ? userEditorDrawer : foundationGrid;
}

function userCenterUserById(userId) {
  return asArray(state.userCenter.users).find((user) => user.userId === userId) || null;
}

function defaultUserRoleId() {
  const roles = asArray(state.userCenter.roles);
  return roles.find((role) => role.roleId === 'mx-user')?.roleId || roles[0]?.roleId || '';
}

function createUserEditorDraft(mode = 'create', userId = '') {
  const user = mode === 'edit' ? userCenterUserById(userId) : null;
  const profile = user?.profile || {};
  const appAccess = user?.appAccess || {};
  return {
    userId: user?.userId || '',
    account: user?.account || '',
    email: user?.email || '',
    displayName: user?.displayName || '',
    password: '',
    passwordConfirm: '',
    roleId: asArray(user?.roleIds)[0] || defaultUserRoleId(),
    roleIds: user?.roleIds?.length ? [...user.roleIds] : [defaultUserRoleId()],
    title: profile.title || '',
    department: profile.department || '',
    location: profile.location || '',
    address: profile.address || '',
    attributesJson: formatJson(profile.attributes || {}),
    homeAppId: appAccess.homeAppId || (mode === 'create' ? MX_H2I_PRODUCT_ID : ''),
    registeredByAppId: appAccess.registeredByAppId || (mode === 'create' ? MX_H2I_PRODUCT_ID : ''),
    allowedAppIds: textFromStringList(appAccess.allowedAppIds || (mode === 'create' ? [MX_H2I_PRODUCT_ID, APP_CENTER_PRODUCT_ID, 'h2o'] : [])),
    deniedAppIds: textFromStringList(appAccess.deniedAppIds),
    provisionOversea: mode === 'create' ? state.userCenter.defaultOverseaOnCreate : false
  };
}

function openUserEditorDrawer(mode = 'edit', userId = '') {
  const normalizedMode = mode === 'create' ? 'create' : 'edit';
  const user = normalizedMode === 'edit' ? userCenterUserById(userId) : null;
  if (normalizedMode === 'edit' && !user) return;
  const entitlement = user ? entitlementForUser(user.userId) : null;
  state.userCenter.drawer = {
    mode: normalizedMode,
    userId: user?.userId || '',
    draft: createUserEditorDraft(normalizedMode, user?.userId || ''),
    // Keep unsaved checkbox choices across the async public-link metadata load,
    // which re-renders the drawer shortly after it opens.
    overseaSiteIds: user ? asArray(entitlement?.siteIds) : []
  };
  state.userCenter.feedback = null;
  state.userCenter.overseaFeedback = null;
  state.userCenter.selectedOverseaUserId = user?.userId || null;
  // Clear any link state carried over from the previously edited user, then load
  // this one's metadata so an existing link is visible without rotating it.
  state.userCenter.overseaLink = null;
  state.userCenter.overseaLinkBusy = false;
  state.userCenter.overseaLinkLoading = Boolean(user?.userId);
  state.userCenter.overseaLinkRequestGeneration += 1;
  const linkRequestGeneration = state.userCenter.overseaLinkRequestGeneration;
  renderUserEditorDrawer();
  if (user?.userId) void loadUserOverseaPublicLinkMeta(user.userId, linkRequestGeneration);
  const openedDrawer = state.userCenter.drawer;
  requestAnimationFrame(() => {
    // Do not steal focus from a field the user has already started editing.
    if (state.userCenter.drawer !== openedDrawer || !userEditorDrawer || userEditorDrawer.hidden || userEditorDrawer.contains(document.activeElement)) return;
    const firstField = userEditorDrawer?.querySelector('[data-user-editor-field="account"]:not([readonly]), [data-user-editor-field="displayName"]');
    firstField?.focus?.();
  });
}

function openSystemSubscriptionsDrawer() {
  state.userCenter.drawer = { mode: 'system-subscriptions' };
  state.userCenter.feedback = null;
  state.userCenter.systemSubscriptionFeedback = null;
  renderUserEditorDrawer();
}

function closeUserEditorDrawer() {
  // Revealed system URLs stay available to the same in-memory Admin session
  // across drawer closes. They are never persisted and are cleared whenever
  // the bound server or ops credential changes.
  state.userCenter.overseaLink = null;
  state.userCenter.overseaLinkBusy = false;
  state.userCenter.overseaLinkLoading = false;
  state.userCenter.overseaLinkRequestGeneration += 1;
  state.userCenter.systemSubscriptionFeedback = null;
  state.userCenter.systemSubscriptionBusy = false;
  state.userCenter.drawer = null;
  state.userCenter.busy = false;
  if (userEditorBackdrop) userEditorBackdrop.hidden = true;
  if (userEditorDrawer) {
    userEditorDrawer.hidden = true;
    userEditorDrawer.innerHTML = '';
  }
}

function userEditorValue(root, field) {
  const element = root.querySelector(`[data-user-editor-field="${field}"]`);
  if (!element) return null;
  if (element.tagName === 'SELECT' && element.multiple) return [...element.selectedOptions].map(option => option.value).join(', ');
  if (element.type === 'checkbox') return element.checked;
  return blankToNull(element.value);
}

function userEditorDraftFromForm(root) {
  const current = state.userCenter.drawer?.draft || {};
  const editing = state.userCenter.drawer?.mode === 'edit';
  return {
    ...current,
    userId: editing ? current.userId : userEditorValue(root, 'userId') || current.userId || '',
    account: userEditorValue(root, 'account') || '',
    email: userEditorValue(root, 'email') || '',
    displayName: userEditorValue(root, 'displayName') || '',
    password: userEditorValue(root, 'password') || '',
    passwordConfirm: userEditorValue(root, 'passwordConfirm') || '',
    roleId: root.querySelector('[data-user-role]:checked')?.value || defaultUserRoleId(),
    roleIds: [...root.querySelectorAll('[data-user-role]:checked')].map(input => input.value),
    title: userEditorValue(root, 'title') || '',
    department: userEditorValue(root, 'department') || '',
    location: userEditorValue(root, 'location') || '',
    address: userEditorValue(root, 'address') || '',
    attributesJson: userEditorValue(root, 'attributesJson') || '{}',
    homeAppId: userEditorValue(root, 'homeAppId') || '',
    registeredByAppId: userEditorValue(root, 'registeredByAppId') || '',
    allowedAppIds: userEditorValue(root, 'allowedAppIds') || '',
    deniedAppIds: userEditorValue(root, 'deniedAppIds') || '',
    provisionOversea: Boolean(userEditorValue(root, 'provisionOversea'))
  };
}

function parseUserAttributesJson(value) {
  const raw = String(value || '').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Attributes JSON must be an object');
  }
  return parsed;
}

async function saveUserCenterUserFromEditor(root) {
  if (state.userCenter.busy) return;
  const draft = userEditorDraftFromForm(root);
  const createMode = state.userCenter.drawer?.mode !== 'edit';
  if (!draft.roleIds.length) {
    state.userCenter.feedback = { kind: 'error', message: '请至少保留一个基础或应用角色。' };
    state.userCenter.drawer.draft = draft; renderUserEditorDrawer(); return;
  }
  if (!draft.account || !draft.displayName) {
    state.userCenter.feedback = { kind: 'error', message: 'Account and display name are required' };
    if (state.userCenter.drawer) state.userCenter.drawer.draft = draft;
    renderUserEditorDrawer();
    return;
  }
  if (createMode && (draft.password || draft.passwordConfirm) && draft.password !== draft.passwordConfirm) {
    state.userCenter.feedback = { kind: 'error', message: 'Password confirmation does not match' };
    if (state.userCenter.drawer) state.userCenter.drawer.draft = draft;
    renderUserEditorDrawer();
    return;
  }
  if (!createMode && (draft.password || draft.passwordConfirm)) {
    state.userCenter.feedback = { kind: 'warning', message: 'Use Update Password before saving profile changes, or clear both password fields' };
    if (state.userCenter.drawer) state.userCenter.drawer.draft = draft;
    renderUserEditorDrawer();
    return;
  }
  let attributes = {};
  try {
    attributes = parseUserAttributesJson(draft.attributesJson);
  } catch (error) {
    state.userCenter.feedback = { kind: 'error', message: error.message };
    if (state.userCenter.drawer) state.userCenter.drawer.draft = draft;
    renderUserEditorDrawer();
    return;
  }
  state.userCenter.busy = true;
  state.userCenter.feedback = {
    kind: 'info',
    message: state.userCenter.drawer?.mode === 'edit' ? 'Saving user' : 'Creating user'
  };
  if (state.userCenter.drawer) state.userCenter.drawer.draft = draft;
  renderUserEditorDrawer();
  try {
    const defaultOverseaSiteIds = createMode && draft.provisionOversea ? overseaAuthoritySites() : [];
    const payload = await fetchJson('/internal/v1/user-center/users', {
      method: 'POST',
      body: {
        userId: state.userCenter.drawer?.mode === 'edit' ? draft.userId : blankToNull(draft.userId),
        account: draft.account,
        email: blankToNull(draft.email),
        displayName: draft.displayName,
        ...(createMode && draft.password ? { password: draft.password } : {}),
        roleIds: draft.roleIds,
        orgIds: ['org_default'],
        profile: {
          title: blankToNull(draft.title),
          department: blankToNull(draft.department),
          location: blankToNull(draft.location),
          address: blankToNull(draft.address),
          attributes
        },
        homeAppId: blankToNull(draft.homeAppId),
        registeredByAppId: blankToNull(draft.registeredByAppId),
        allowedAppIds: stringListFromText(draft.allowedAppIds),
        deniedAppIds: stringListFromText(draft.deniedAppIds),
        replaceAppAccess: true,
        defaultOverseaSiteIds,
        provisionOversea: defaultOverseaSiteIds.length > 0,
        requestedBy: 'desktop-admin',
        requestId: `desktop-user-${Date.now()}`
      }
    });
    const saved = payload.user || {};
    const savedUserId = saved.userId || draft.userId;
    state.userCenter.drawer = {
      mode: 'edit',
      userId: savedUserId,
      draft: {
        userId: savedUserId,
        account: saved.account || draft.account,
        email: saved.email || draft.email,
        displayName: saved.displayName || draft.displayName,
        password: '',
        passwordConfirm: '',
        roleId: asArray(saved.roleIds)[0] || draft.roleId,
        roleIds: asArray(saved.roleIds),
        title: saved.profile?.title || draft.title,
        department: saved.profile?.department || draft.department,
        location: saved.profile?.location || draft.location,
        address: saved.profile?.address || draft.address,
        attributesJson: formatJson(saved.profile?.attributes || attributes),
        homeAppId: saved.appAccess?.homeAppId || draft.homeAppId,
        registeredByAppId: saved.appAccess?.registeredByAppId || draft.registeredByAppId,
        allowedAppIds: textFromStringList(saved.appAccess?.allowedAppIds || stringListFromText(draft.allowedAppIds)),
        deniedAppIds: textFromStringList(saved.appAccess?.deniedAppIds || stringListFromText(draft.deniedAppIds)),
        provisionOversea: false
      }
    };
    state.userCenter.selectedOverseaUserId = savedUserId || null;
    state.userCenter.feedback = {
      kind: 'success',
      message: `Saved ${saved.displayName || draft.displayName || savedUserId}`
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.feedback = { kind: 'error', message: error.message };
    renderUserEditorDrawer();
  } finally {
    state.userCenter.busy = false;
    renderUserCenterSurfaces();
  }
}

async function updateUserCenterPasswordFromEditor(root) {
  if (state.userCenter.busy || state.userCenter.drawer?.mode !== 'edit') return;
  const draft = userEditorDraftFromForm(root);
  if (!draft.password) {
    state.userCenter.feedback = { kind: 'error', message: 'Enter a new password' };
    state.userCenter.drawer.draft = draft;
    renderUserEditorDrawer();
    return;
  }
  if (draft.password !== draft.passwordConfirm) {
    state.userCenter.feedback = { kind: 'error', message: 'Password confirmation does not match' };
    state.userCenter.drawer.draft = draft;
    renderUserEditorDrawer();
    return;
  }
  const userId = state.userCenter.drawer.userId;
  state.userCenter.busy = true;
  state.userCenter.drawer.draft = draft;
  state.userCenter.feedback = { kind: 'info', message: 'Updating password and revoking existing tokens' };
  renderUserEditorDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}/password`, {
      method: 'POST',
      body: {
        password: draft.password,
        requestedBy: 'desktop-admin',
        requestId: `desktop-user-password-${Date.now()}`
      }
    });
    state.userCenter.drawer.draft = {
      ...draft,
      password: '',
      passwordConfirm: ''
    };
    state.userCenter.feedback = {
      kind: 'success',
      message: `Password updated; ${payload.password?.tokensRevoked || 0} existing token(s) revoked`
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.userCenter.busy = false;
    renderUserCenterSurfaces();
  }
}

async function deleteUserCenterUserFromEditor() {
  if (state.userCenter.busy || state.userCenter.drawer?.mode !== 'edit') return;
  const userId = state.userCenter.drawer.userId;
  const user = userCenterUserById(userId);
  if (!user) return;
  const label = user.account || user.displayName || userId;
  if (!window.confirm(`Delete user ${label}? This removes the local credential, tokens and user-scoped app records. This action cannot be undone.`)) return;
  state.userCenter.busy = true;
  state.userCenter.feedback = { kind: 'info', message: `Deleting ${label}` };
  renderUserEditorDrawer();
  try {
    await fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      body: {
        requestedBy: 'desktop-admin',
        requestId: `desktop-user-delete-${Date.now()}`
      }
    });
    state.userCenter.drawer = null;
    state.userCenter.selectedOverseaUserId = null;
    await refreshUserCenterPanels();
    state.userCenter.feedback = { kind: 'success', message: `Deleted ${label}` };
  } catch (error) {
    state.userCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.userCenter.busy = false;
    renderUserCenterSurfaces();
  }
}

async function assignUserOverseaFromAdmin(input = {}) {
  if (state.userCenter.overseaBusy) return;
  const root = userCenterControlRoot();
  const userId = state.userCenter.drawer?.userId || blankToNull(root.querySelector('[data-oversea-user]')?.value);
  const siteIds = Array.isArray(input.siteIds)
    ? uniqueStringList(input.siteIds)
    : [...root.querySelectorAll('[data-oversea-site]:checked')]
        .map((item) => item.value)
        .filter(Boolean);
  if (!userId) {
    state.userCenter.overseaFeedback = { kind: 'error', message: 'Select a user first' };
    renderUserCenterSurfaces();
    return;
  }
  state.userCenter.selectedOverseaUserId = userId;
  state.userCenter.overseaBusy = true;
  state.userCenter.overseaFeedback = {
    kind: 'info',
    message: siteIds.length ? 'Issuing user Oversea entitlement' : 'Disabling user Oversea access'
  };
  renderUserCenterSurfaces();
  try {
    const payload = await fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}/oversea`, {
      method: 'POST',
      body: {
        siteIds,
        requestedBy: 'desktop-admin',
        requestId: `desktop-user-oversea-${Date.now()}`
      }
    });
    if (state.userCenter.drawer?.userId === userId) {
      state.userCenter.drawer.overseaSiteIds = asArray(payload.entitlement?.siteIds);
    }
    const assignedCount = asArray(payload.entitlement?.siteIds).length;
    let syncPayload = null;
    if (assignedCount) {
      state.userCenter.overseaFeedback = {
        kind: 'info',
        message: `Assigned ${assignedCount} site(s); syncing this user to remote`
      };
      renderUserCenterSurfaces();
      try {
        syncPayload = await runUserOverseaRuntimeSync(userId, siteIds, `desktop-user-oversea-sync-after-assign-${Date.now()}`);
      } catch (syncError) {
        syncPayload = { sync: { reports: [{ status: 'failed', stderr: syncError.message }] } };
      }
    }
    const syncReports = asArray(syncPayload?.sync?.reports);
    const syncPassed = syncReports.filter((report) => report.status === 'passed').length;
    const syncBlocked = syncReports.filter((report) => report.status === 'blocked').length;
    const syncFailed = syncReports.filter((report) => report.status === 'failed').length;
    state.userCenter.overseaFeedback = {
      kind: syncFailed ? 'error' : syncBlocked ? 'warning' : 'success',
      message: assignedCount
        ? `Assigned ${assignedCount} site(s); remote sync ${syncPassed} passed${syncBlocked ? ` / ${syncBlocked} blocked` : ''}${syncFailed ? ` / ${syncFailed} failed` : ''}`
        : 'Disabled Oversea access'
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.overseaFeedback = { kind: 'error', message: error.message };
    renderUserCenterSurfaces();
  } finally {
    state.userCenter.overseaBusy = false;
    renderUserCenterSurfaces();
  }
}

async function disableUserOverseaFromAdmin() {
  const userId = state.userCenter.drawer?.userId;
  const entitlement = entitlementForUser(userId);
  if (!userId || entitlement?.status !== 'active' || !asArray(entitlement.siteIds).length) return;
  if (!window.confirm(
    `Disable Oversea access for ${userCenterUserById(userId)?.account || userId}?\n\n`
    + 'All Oversea sites disappear from the next subscription refresh. You can explicitly enable a site again later.'
  )) return;
  await assignUserOverseaFromAdmin({ siteIds: [] });
}

async function runUserOverseaRuntimeSync(userId, siteIds, requestId) {
  return fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}/oversea/sync-runtime`, {
    method: 'POST',
    body: {
      siteIds,
      confirmRemoteExecution: true,
      requestedBy: 'desktop-admin',
      requestId
    }
  });
}

async function issueUserOverseaPublicLink() {
  const userId = state.userCenter.drawer?.userId;
  if (!userId || state.userCenter.overseaLinkBusy || state.userCenter.overseaLinkLoading) return;
  const generation = state.userCenter.overseaLinkRequestGeneration;
  const existing = state.userCenter.overseaLink?.userId === userId ? state.userCenter.overseaLink : null;
  if (existing?.loadError) return;
  // Rotating silently invalidates whatever the user already pasted into Clash,
  // so make that consequence explicit rather than surprising them later.
  if ((existing?.meta || existing?.issued) && !window.confirm(
    'Rotate the public subscription link?\n\nThe current URL stops working immediately and every client using it must be updated.'
  )) return;
  state.userCenter.overseaLinkBusy = true;
  renderUserEditorDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}/oversea/subscription-link`, {
      method: 'POST',
      body: { requestedBy: 'desktop-admin', requestId: `desktop-oversea-link-${Date.now()}` }
    });
    if (!userOverseaLinkRequestIsCurrent(userId, generation)) return;
    state.userCenter.overseaLink = {
      userId,
      issued: payload.link || null,
      meta: payload.link ? { issuedAt: payload.link.issuedAt, expiresAt: payload.link.expiresAt } : null,
      feedback: { kind: 'success', message: 'Public link issued.' }
    };
  } catch (error) {
    if (!userOverseaLinkRequestIsCurrent(userId, generation)) return;
    state.userCenter.overseaLink = {
      userId,
      issued: null,
      meta: state.userCenter.overseaLink?.userId === userId ? state.userCenter.overseaLink.meta : null,
      feedback: { kind: 'error', message: `Issue failed: ${error.message}` }
    };
  } finally {
    if (userOverseaLinkRequestIsCurrent(userId, generation)) {
      state.userCenter.overseaLinkBusy = false;
      renderUserEditorDrawer();
    }
  }
}

async function revokeUserOverseaPublicLink() {
  const userId = state.userCenter.drawer?.userId;
  if (!userId || state.userCenter.overseaLinkBusy || state.userCenter.overseaLinkLoading) return;
  const generation = state.userCenter.overseaLinkRequestGeneration;
  if (state.userCenter.overseaLink?.userId === userId && state.userCenter.overseaLink.loadError) return;
  if (!window.confirm('Revoke the public subscription link?\n\nAny Clash client using it stops updating immediately. H2O is unaffected.')) return;
  state.userCenter.overseaLinkBusy = true;
  renderUserEditorDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}/oversea/subscription-link`, {
      method: 'DELETE'
    });
    if (!userOverseaLinkRequestIsCurrent(userId, generation)) return;
    state.userCenter.overseaLink = {
      userId,
      issued: null,
      meta: null,
      feedback: { kind: 'success', message: `Revoked ${Number(payload.revoked || 0)} link(s).` }
    };
  } catch (error) {
    if (!userOverseaLinkRequestIsCurrent(userId, generation)) return;
    state.userCenter.overseaLink = {
      userId,
      issued: null,
      meta: state.userCenter.overseaLink?.userId === userId ? state.userCenter.overseaLink.meta : null,
      feedback: { kind: 'error', message: `Revoke failed: ${error.message}` }
    };
  } finally {
    if (userOverseaLinkRequestIsCurrent(userId, generation)) {
      state.userCenter.overseaLinkBusy = false;
      renderUserEditorDrawer();
    }
  }
}

/** Metadata only; the plaintext URL exists solely in the issue response. */
async function loadUserOverseaPublicLinkMeta(userId, generation) {
  if (!userId) return;
  let meta = null;
  let loadError = null;
  try {
    const payload = await fetchJson(`/internal/v1/user-center/users/${encodeURIComponent(userId)}/oversea/subscription-link`);
    meta = payload.link || null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
  }
  if (!userOverseaLinkRequestIsCurrent(userId, generation)) return;
  const current = state.userCenter.overseaLink?.userId === userId ? state.userCenter.overseaLink : null;
  // Never erase the one-time plaintext issue response with a late metadata GET.
  state.userCenter.overseaLink = current?.issued
    ? { ...current, meta: meta || current.meta || null, loadError }
    : { userId, issued: null, meta, loadError, feedback: null };
  state.userCenter.overseaLinkLoading = false;
  renderUserEditorDrawer();
}

function retryUserOverseaPublicLinkMeta() {
  const userId = state.userCenter.drawer?.userId;
  if (!userId || state.userCenter.overseaLinkLoading || state.userCenter.overseaLinkBusy) return;
  state.userCenter.overseaLinkRequestGeneration += 1;
  const generation = state.userCenter.overseaLinkRequestGeneration;
  state.userCenter.overseaLinkLoading = true;
  state.userCenter.overseaLink = { userId, issued: null, meta: null, loadError: null, feedback: null };
  renderUserEditorDrawer();
  void loadUserOverseaPublicLinkMeta(userId, generation);
}

function userOverseaLinkRequestIsCurrent(userId, generation) {
  return state.userCenter.drawer?.mode === 'edit'
    && state.userCenter.drawer?.userId === userId
    && state.userCenter.overseaLinkRequestGeneration === generation;
}

async function syncUserOverseaRuntimeFromAdmin(input = {}) {
  if (state.userCenter.overseaSyncBusy || state.userCenter.overseaBusy) return;
  const root = userCenterControlRoot();
  const userId = input.userId || state.userCenter.drawer?.userId || blankToNull(root.querySelector('[data-oversea-user]')?.value);
  let siteIds = asArray(input.siteIds);
  if (!siteIds.length) siteIds = [...root.querySelectorAll('[data-oversea-site]:checked')]
    .map((item) => item.value)
    .filter(Boolean);
  if (!userId) {
    state.userCenter.overseaFeedback = { kind: 'error', message: 'Select a user first' };
    renderUserCenterSurfaces();
    return;
  }
  const entitlement = entitlementForUser(userId);
  if (!siteIds.length) siteIds = asArray(entitlement?.siteIds);
  if (!siteIds.length) {
    state.userCenter.overseaFeedback = { kind: 'error', message: 'Assign at least one Oversea site before syncing' };
    renderUserCenterSurfaces();
    return;
  }
  state.userCenter.selectedOverseaUserId = userId;
  state.userCenter.overseaSyncBusy = true;
  state.userCenter.overseaFeedback = { kind: 'info', message: 'Syncing this user to selected remote site(s)' };
  renderUserCenterSurfaces();
  try {
    const payload = await runUserOverseaRuntimeSync(userId, siteIds, `desktop-user-oversea-sync-${Date.now()}`);
    const reports = asArray(payload.sync?.reports);
    const passed = reports.filter((report) => report.status === 'passed').length;
    const blocked = reports.filter((report) => report.status === 'blocked').length;
    const failed = reports.filter((report) => report.status === 'failed').length;
    // 只报计数的话，admin 只能看到「1 blocked / 1 failed」，却不知道是哪台机器、
    // 缺什么（多半是那个站点没有 active 的 oversea SSH profile）。
    const detail = reports
      .filter((report) => report.status !== 'passed')
      .map((report) => `${report.siteId}: ${userOverseaSyncReportReason(report)}`)
      .join('；');
    state.userCenter.overseaFeedback = {
      kind: failed ? 'error' : blocked ? 'warning' : 'success',
      message: `Remote sync ${passed} passed${blocked ? ` / ${blocked} blocked` : ''}${failed ? ` / ${failed} failed` : ''}${detail ? ` — ${detail}` : ''}`
    };
    await refreshUserCenterPanels();
  } catch (error) {
    state.userCenter.overseaFeedback = { kind: 'error', message: error.message };
    renderUserCenterSurfaces();
  } finally {
    state.userCenter.overseaSyncBusy = false;
    renderUserCenterSurfaces();
  }
}

/** First gate failure if the sync never ran; otherwise whatever the remote said. */
function userOverseaSyncReportReason(report) {
  const gateFailures = asArray(report?.diagnosis?.gateFailures).filter(Boolean);
  if (gateFailures.length) return gateFailures.join(', ');
  const summary = String(report?.diagnosis?.summary || '').trim();
  if (summary) return summary;
  const stderr = String(report?.stderr || '').trim().split('\n').filter(Boolean)[0];
  return stderr || report?.status || 'unknown';
}

async function enrollHomeRelayFromAdmin(root = foundationGrid) {
  if (state.relayEnrollment.busy) return;
  const draft = relayEnrollmentDraftFromForm(root);
  if (!draft.publicKey) {
    state.relayEnrollment.feedback = { kind: 'error', message: 'Home WireGuard public key is required' };
    renderFoundationGrid(state.dashboard?.overview || {});
    renderAppCenterProductNetwork();
    return;
  }
  state.relayEnrollment.busy = true;
  state.relayEnrollment.feedback = { kind: 'info', message: 'Creating product relay lease' };
  renderFoundationGrid(state.dashboard?.overview || {});
  renderAppCenterProductNetwork();
  try {
    const product = await ensureRelayProductNetwork(draft);
    const productSecondOctet = productSecondOctetFromProduct(product)
      || normalizeProductSecondOctet(draft.productSecondOctet, defaultProductSecondOctet(draft.productId, draft.mode));
    state.relayEnrollment.draft = {
      ...draft,
      productSecondOctet
    };
    const payload = await fetchJson('/internal/v1/launcher-network/enrollments', {
      method: 'POST',
      body: {
        productId: draft.productId,
        mode: draft.mode,
        identityKind: draft.identityKind,
        siteId: draft.siteId,
        installId: draft.installId,
        deviceId: draft.deviceId,
        userId: draft.identityKind === 'user' ? draft.userId : null,
        deviceLabel: draft.deviceLabel,
        platform: 'desktop-admin',
        publicKey: draft.publicKey,
        requestedBy: 'desktop-admin',
        requestId: `desktop-relay-enroll-${Date.now()}`
      }
    });
    const lease = payload.lease || null;
    state.relayEnrollment.result = lease;
    state.relayEnrollment.feedback = {
      kind: 'success',
      message: lease ? `Product lease ${lease.leaseIp}` : 'Product relay lease created'
    };
    if (lease?.leaseId) {
      upsertLocalLauncherLease(lease);
      if (launcherLeaseIsRuntimeClient(lease)) {
        state.domesticPeerDraft = {
          productId: lease.productId || draft.productId,
          productSecondOctet: productSecondOctetFromIp(lease.leaseIp) || productSecondOctet,
          leaseId: lease.leaseId,
          peerRole: launcherLeaseRole(lease),
          leaseIp: lease.leaseIp || '',
          publicKey: lease.publicKey || draft.publicKey
        };
      }
    }
  } catch (error) {
    state.relayEnrollment.feedback = { kind: 'error', message: error.message };
  } finally {
    state.relayEnrollment.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderAppCenterProductNetwork();
  }
}

function renderSshProfiles(profiles) {
  const kindFilter = sshProfileListKindFilter();
  const items = kindFilter
    ? asArray(profiles).filter((profile) => profile.kind === kindFilter)
    : asArray(profiles);
  sshProfileCount.textContent = String(items.length);
  syncSshProfilePlanNetworkFields();
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  renderSshProfileBootstrap();
  renderSshProfileShadowSetup();
  renderSshProfileReadiness();
  if (!items.length) {
    sshProfileList.innerHTML = `<div class="empty-state">No ${kindFilter ? deploymentKindLabel(kindFilter) : 'SSH'} profiles</div>`;
    return;
  }
  sshProfileList.innerHTML = items.map((profile) => `
    <button
      class="ssh-profile-item ${profile.profileId === state.selectedSshProfileId ? 'is-selected' : ''}"
      type="button"
      data-profile-id="${escapeHtml(profile.profileId)}"
    >
      <span class="ssh-profile-head">
        <strong>${escapeHtml(profile.siteId)}</strong>
        <span class="profile-status" data-status="${escapeHtml(profile.status)}">${escapeHtml(profile.status)}</span>
      </span>
      <span class="ssh-profile-target">
        <span>${escapeHtml(profile.kind)} / ${escapeHtml(profile.sshUser)}@${escapeHtml(profile.host || '-')}</span>
        <span>:${escapeHtml(profile.sshPort)}</span>
      </span>
      <dl class="ssh-profile-meta">
        <div>
          <dt>Identity</dt>
          <dd>${escapeHtml(profile.identityFile || '-')}</dd>
        </div>
        <div>
          <dt>Known Hosts</dt>
          <dd>${escapeHtml(profile.knownHostsFile || '-')}</dd>
        </div>
        <div>
          <dt>SSH Config</dt>
          <dd>${escapeHtml(profile.sshConfigFile || '-')}</dd>
        </div>
        <div>
          <dt>Strict</dt>
          <dd>${escapeHtml(profile.strictHostKeyChecking)}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd>${formatTime(profile.updatedAt)}</dd>
        </div>
      </dl>
      ${profile.warnings && profile.warnings.length ? `<span class="ssh-profile-warning">${escapeHtml(profile.warnings[0])}</span>` : ''}
    </button>
  `).join('');
  for (const item of sshProfileList.querySelectorAll('.ssh-profile-item')) {
    item.addEventListener('click', () => {
      const profile = items.find((candidate) => candidate.profileId === item.dataset.profileId);
      if (!profile) return;
      state.selectedSshProfileId = profile.profileId;
      state.sshProfileFeedback = null;
      state.sshProfileBootstrap = null;
      state.sshProfileShadowSetup = null;
      state.sshProfileReadiness = null;
      state.sshRuntimePolicy = null;
      fillSshProfileForm(profile);
      renderSshProfiles(state.sshProfiles);
      renderSshProfileReadiness();
    });
  }
}

function sshProfileListKindFilter() {
  if (state.adminSection !== 'deployment') return null;
  return state.deploymentKind === 'domestic' || state.deploymentKind === 'oversea'
    ? state.deploymentKind
    : null;
}

function fillSshProfileForm(profile) {
  const previousFormKey = `${sshProfileKind.value}:${blankToNull(sshProfileSiteId.value) || ''}`;
  const runtime = overseaRuntimeForSiteId(profile.siteId);
  const workerBaseUrl = normalizeWorkerBaseValue(profile.workerInternalBaseUrl)
    || normalizeWorkerBaseValue(runtime.workerInternalBaseUrl)
    || defaultWorkerInternalBaseUrl();
  const profileKind = profile.kind === 'domestic' ? 'domestic' : 'oversea';
  const nextFormKey = `${profileKind}:${profile.siteId || ''}`;
  sshProfileId.value = profile.profileId || '';
  sshProfileSiteId.value = profile.siteId || '';
  sshProfileKind.value = profileKind;
  sshProfileHost.value = profile.host || '';
  sshProfileUser.value = profile.sshUser || 'root';
  sshProfilePassword.value = '';
  sshProfileRotateKey.checked = false;
  sshProfilePort.value = String(profile.sshPort || 22);
  sshProfileHy2Ports.value = profile.kind === 'oversea' ? (profile.serverPorts || runtime.serverPorts) : '';
  sshProfileHealthPort.value = profile.kind === 'oversea' ? String(positiveNumberOrNull(profile.exportPort) || runtime.exportPort) : '';
  if (sshProfileBandwidthMode) sshProfileBandwidthMode.value = profile.bandwidth?.mode || 'limited';
  if (sshProfileBandwidthUp) sshProfileBandwidthUp.value = String(profile.bandwidth?.upMbps || 30);
  if (sshProfileBandwidthDown) sshProfileBandwidthDown.value = String(profile.bandwidth?.downMbps || 30);
  sshProfileWorkerInternalUrl.value = profile.kind === 'oversea' ? workerBaseUrl : '';
  sshProfileOverseaCallbackUrl.value = profile.kind === 'oversea' ? (profile.overseaCallbackBaseUrl || runtime.overseaCallbackBaseUrl || '') : '';
  sshProfileStrict.value = profile.strictHostKeyChecking || 'yes';
  sshProfileBatchMode.value = profile.batchMode || 'yes';
  sshProfileTimeout.value = String(profile.connectTimeoutSeconds || 30);
  sshProfileIdentity.value = profile.identityFile || '';
  sshProfileKnownHosts.value = profile.knownHostsFile || '';
  sshProfileConfigFile.value = profile.sshConfigFile || '';
  sshProfileHostKeyAlias.value = profile.hostKeyAlias || profile.siteId || '';
  syncSshProfilePlanNetworkFields({ reset: previousFormKey !== nextFormKey });
}

function primeSshProfileForm(pipelines) {
  if (sshProfileSiteId.value.trim()) return;
  const kind = state.deploymentKind === 'domestic' ? 'domestic' : 'oversea';
  const pipeline = asArray(pipelines).find((item) => item.kind === kind) || null;
  fillNewSshProfileForm(kind, pipeline?.siteId || defaultSiteIdForKind(kind));
}

function defaultSiteIdForKind(kind) {
  return kind === 'domestic' ? 'domestic-main' : 'oversea-main';
}

function formSiteKindMismatch(kind, siteId) {
  if (!siteId) return false;
  if (kind === 'domestic') return /^oversea([._-]|$)/i.test(siteId);
  return /^domestic([._-]|$)/i.test(siteId);
}

function syncSshProfileFormForDeploymentKind(kind) {
  const normalizedKind = kind === 'domestic' ? 'domestic' : 'oversea';
  const formProfile = asArray(state.sshProfiles).find((profile) => profile.profileId && profile.profileId === sshProfileId.value.trim());
  const currentSiteId = blankToNull(sshProfileSiteId.value);
  const currentKind = sshProfileKind.value === 'domestic' ? 'domestic' : 'oversea';
  const needsReset = currentKind !== normalizedKind
    || (formProfile && formProfile.kind !== normalizedKind)
    || formSiteKindMismatch(normalizedKind, currentSiteId);
  if (!needsReset) return;

  const selectedProfile = asArray(state.sshProfiles).find((profile) => (
    profile.kind === normalizedKind
    && (
      profile.profileId === state.selectedSshProfileId
      || profile.siteId === state.selectedSiteId
    )
  ));
  const fallbackProfile = selectedProfile
    || asArray(state.sshProfiles).find((profile) => profile.kind === normalizedKind && profile.siteId === defaultSiteIdForKind(normalizedKind))
    || asArray(state.sshProfiles).find((profile) => profile.kind === normalizedKind);

  state.selectedSshProfileId = fallbackProfile?.profileId || null;
  state.sshProfileBootstrap = null;
  state.sshProfileShadowSetup = null;
  state.sshProfileReadiness = null;
  state.sshRuntimePolicy = null;
  if (fallbackProfile) {
    fillSshProfileForm(fallbackProfile);
  } else {
    fillNewSshProfileForm(normalizedKind, defaultSiteIdForKind(normalizedKind));
  }
}

function renderSshProfileFeedback() {
  const feedback = state.sshProfileFeedback;
  sshProfileFeedback.textContent = feedback?.message || '';
  if (feedback?.kind) {
    sshProfileFeedback.dataset.kind = feedback.kind === 'success' ? 'success' : feedback.kind === 'error' ? 'error' : 'info';
  } else {
    sshProfileFeedback.removeAttribute('data-kind');
  }
}

function renderSshProfileSaveState() {
  const oversea = sshProfileKind.value === 'oversea';
  if (sshProfileBandwidthMode) sshProfileBandwidthMode.disabled = !oversea;
  for (const field of [sshProfileBandwidthUp, sshProfileBandwidthDown]) {
    if (field) field.disabled = !oversea || sshProfileBandwidthMode?.value === 'unlimited';
  }
  sshProfileSave.disabled = state.sshProfileBusy;
  sshProfileSave.textContent = state.sshProfileBusy ? 'Saving' : 'Save Profile';
  sshProfileRefreshHostKey.disabled = state.sshProfileBusy || state.sshHostKeyBusy || !blankToNull(sshProfileSiteId.value) || !blankToNull(sshProfileHost.value);
  sshProfileRefreshHostKey.textContent = state.sshHostKeyBusy ? 'Refreshing' : 'Refresh Host Key';
  sshProfileBootstrap.disabled = state.sshProfileBusy || state.sshBootstrapBusy || !blankToNull(sshProfileSiteId.value) || !blankToNull(sshProfileHost.value);
  sshProfileBootstrap.textContent = state.sshBootstrapBusy ? 'Bootstrapping' : 'Bootstrap Key';
  const profileKind = sshProfileKind.value === 'domestic' ? 'domestic' : 'oversea';
  const planNetworkInput = sshProfilePlanNetworkInput(profileKind);
  const planNetworkFailure = sshProfilePlanNetworkValidationFailure(profileKind, planNetworkInput);
  sshProfileCreatePlan.disabled = state.sshProfileBusy
    || state.sshPlanBusy
    || !sshProfileId.value.trim()
    || Boolean(planNetworkFailure);
  sshProfileCreatePlan.textContent = state.sshPlanBusy ? 'Creating' : 'Create Plan';
  sshProfileShadowSetup.disabled = state.sshProfileBusy || state.sshShadowBusy || sshProfileKind.value !== 'oversea' || !blankToNull(sshProfileSiteId.value) || !blankToNull(sshProfileHost.value);
  sshProfileShadowSetup.textContent = state.sshShadowBusy ? 'Setting up' : 'Shadow Setup';
  sshProfileReadinessRun.disabled = state.sshProfileBusy || state.sshReadinessBusy || !selectedSshProfileId();
  sshProfileReadinessRun.textContent = state.sshReadinessBusy ? 'Checking' : 'Check Readiness';
  sshProfileReadinessExecute.disabled = state.sshProfileBusy || state.sshReadinessBusy || !selectedSshProfileId();
  sshProfileReadinessExecute.textContent = state.sshReadinessBusy ? 'Running' : 'Run Readonly Probe';
  sshProfilePolicyEnable.disabled = state.sshProfileBusy || state.sshPolicyBusy || !selectedSshProfileId();
  sshProfilePolicyEnable.textContent = state.sshPolicyBusy ? 'Saving' : 'Allow Readonly';
}

function renderSshProfileBootstrap() {
  const bootstrap = state.sshProfileBootstrap;
  if (!bootstrap) {
    sshProfileBootstrapResult.innerHTML = '';
    return;
  }
  const gates = bootstrap.gates || {};
  const warnings = asArray(bootstrap.warnings);
  const nextActions = asArray(bootstrap.nextActions);
  sshProfileBootstrapResult.innerHTML = `
    <section class="ssh-bootstrap-card" data-status="${escapeHtml(normalizeStageStatus(bootstrap.status))}">
      <div class="ssh-bootstrap-head">
        <span>
          <strong>SSH Key Bootstrap</strong>
          <small>${escapeHtml(bootstrap.sshUser || '-')}@${escapeHtml(bootstrap.host || '-')}:${escapeHtml(bootstrap.sshPort || '-')}</small>
        </span>
        <span class="profile-status" data-status="${escapeHtml(bootstrap.status || 'planned')}">${escapeHtml(bootstrap.status || 'planned')}</span>
      </div>
      <dl class="ssh-readiness-meta">
        <div>
          <dt>Identity</dt>
          <dd>${escapeHtml(bootstrap.key?.identityFile || '-')}</dd>
        </div>
        <div>
          <dt>Known Hosts</dt>
          <dd>${escapeHtml(`${bootstrap.knownHosts?.status || '-'} / ${bootstrap.knownHosts?.lineCount ?? 0} lines`)}</dd>
        </div>
        <div>
          <dt>SSH Config</dt>
          <dd>${escapeHtml(bootstrap.key?.sshConfigFile || '-')}</dd>
        </div>
        <div>
          <dt>Env Gate</dt>
          <dd>${escapeHtml(`${gates.envGate?.status || '-'} / ${gates.envGate?.variable || '-'}`)}</dd>
        </div>
        <div>
          <dt>Request</dt>
          <dd>${escapeHtml(gates.requestGate?.status || '-')}</dd>
        </div>
        <div>
          <dt>Install</dt>
          <dd>${escapeHtml(bootstrap.install?.status || '-')}</dd>
        </div>
        <div>
          <dt>Next</dt>
          <dd>${escapeHtml(nextActions.join(' / ') || '-')}</dd>
        </div>
      </dl>
      <pre class="ssh-readiness-command">${escapeHtml(bootstrap.install?.command || '-')}</pre>
      <pre class="ssh-readiness-command">${escapeHtml(bootstrap.install?.verifyCommand || '-')}</pre>
      ${warnings.length ? `
        <ul class="ssh-readiness-failures">
          ${warnings.slice(0, 5).map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}
        </ul>
      ` : ''}
    </section>
  `;
}

function renderSshProfileShadowSetup() {
  const setup = state.sshProfileShadowSetup;
  if (!setup) {
    sshProfileShadowResult.innerHTML = '';
    return;
  }
  const steps = asArray(setup.steps);
  const blockedReasons = asArray(setup.blockedReasons);
  const warnings = asArray(setup.warnings);
  sshProfileShadowResult.innerHTML = `
    <section class="ssh-bootstrap-card ssh-shadow-card" data-status="${escapeHtml(normalizeStageStatus(setup.status))}">
      <div class="ssh-bootstrap-head">
        <span>
          <strong>Oversea Shadow Setup</strong>
          <small>${escapeHtml(setup.boundary || 'internal-shadow-no-remote-mutation')}</small>
        </span>
        <span class="profile-status" data-status="${escapeHtml(setup.status || 'planned')}">${escapeHtml(setup.status || 'planned')}</span>
      </div>
      <dl class="ssh-readiness-meta">
        <div>
          <dt>Profile</dt>
          <dd>${escapeHtml(setup.profileId || '-')}</dd>
        </div>
        <div>
          <dt>Plan</dt>
          <dd>${escapeHtml(setup.planId || '-')}</dd>
        </div>
        <div>
          <dt>Runner</dt>
          <dd>${escapeHtml(setup.runnerSessionId || '-')}</dd>
        </div>
        <div>
          <dt>Job</dt>
          <dd>${escapeHtml(setup.jobId || '-')}</dd>
        </div>
        <div>
          <dt>Report</dt>
          <dd>${escapeHtml(setup.reportId || '-')}</dd>
        </div>
        <div>
          <dt>AWX</dt>
          <dd>${escapeHtml(`${setup.providerId || 'env/default'} / ${setup.awxCheckStatus || 'not-checked'}`)}</dd>
        </div>
      </dl>
      <div class="shadow-step-grid">
        ${steps.map((step) => `
          <article data-status="${escapeHtml(normalizeStageStatus(step.status))}">
            <span>${escapeHtml(step.stepId || 'step')}</span>
            <strong>${escapeHtml(step.status || 'unknown')}</strong>
            <small>${escapeHtml(step.objectId || '-')}</small>
          </article>
        `).join('')}
      </div>
      ${blockedReasons.length ? `<ul class="ssh-readiness-failures">${blockedReasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join('')}</ul>` : ''}
      ${warnings.length ? `<p class="awx-provider-warning">${escapeHtml(warnings[0])}</p>` : ''}
    </section>
  `;
}

function renderSshProfileReadiness() {
  const readiness = state.sshProfileReadiness;
  const selectedProfileId = selectedSshProfileId();
  const status = readiness?.status || (selectedProfileId ? 'idle' : 'none');
  sshReadinessStatus.textContent = status;
  sshReadinessStatus.dataset.health = normalizeStageStatus(status);
  if (!selectedProfileId) {
    sshProfileReadiness.innerHTML = '<div class="empty-state">No SSH profile selected</div>';
    return;
  }
  if (!readiness) {
    sshProfileReadiness.innerHTML = '<div class="empty-state">No readiness check</div>';
    return;
  }
  const gates = sshReadinessGateCards(readiness);
  const failures = [
    ...asArray(readiness.gateFailures),
    ...asArray(readiness.executionFailures)
  ];
  sshProfileReadiness.innerHTML = `
    <section class="workflow-stepper readiness-stepper" aria-label="SSH readiness gates">
      ${gates.map((gate, index) => `
        <div class="workflow-step" data-status="${escapeHtml(normalizeStageStatus(gate.status))}">
          <span class="workflow-step-index">${index + 1}</span>
          <strong>${escapeHtml(gate.label)}</strong>
          <small>${escapeHtml(gate.detail)}</small>
        </div>
      `).join('')}
    </section>
    <dl class="ssh-readiness-meta">
      <div>
        <dt>Mode</dt>
        <dd>${escapeHtml(readiness.mode || '-')}</dd>
      </div>
      <div>
        <dt>Boundary</dt>
        <dd>${escapeHtml(readiness.boundary || '-')}</dd>
      </div>
      <div>
        <dt>Execution</dt>
        <dd>${escapeHtml(readiness.execution || '-')}</dd>
      </div>
      <div>
        <dt>Policy</dt>
        <dd>${escapeHtml(formatRuntimePolicy(readiness.gates?.configGate?.policy || state.sshRuntimePolicy))}</dd>
      </div>
    </dl>
    <pre class="ssh-readiness-command">${escapeHtml(readiness.command || '-')}</pre>
    ${readiness.executionResult ? `
      <div class="ssh-readiness-output">
        <pre>${escapeHtml(readiness.executionResult.stdout || '')}</pre>
        <pre>${escapeHtml(readiness.executionResult.stderr || '')}</pre>
      </div>
    ` : ''}
    ${failures.length ? `
      <ul class="ssh-readiness-failures">
        ${failures.slice(0, 5).map((failure) => `<li>${escapeHtml(failure)}</li>`).join('')}
      </ul>
    ` : ''}
  `;
}

function sshReadinessGateCards(readiness) {
  const gates = readiness.gates || {};
  const envGate = gates.envGate || {};
  const configGate = gates.configGate || {};
  const requestGate = gates.requestGate || {};
  const profileStatus = asArray(readiness.gateFailures).length > 0 ? 'blocked' : readiness.status;
  return [
    {
      label: 'Profile',
      status: profileStatus,
      detail: `${readiness.sshProfile?.sshUser || '-'}@${readiness.sshProfile?.host || '-'}:${readiness.sshProfile?.sshPort || '-'}`
    },
    {
      label: 'Env',
      status: envGate.status || 'planned',
      detail: envGate.value || 'missing'
    },
    {
      label: 'Config',
      status: configGate.status || 'planned',
      detail: formatRuntimePolicy(configGate.policy || state.sshRuntimePolicy)
    },
    {
      label: 'Request',
      status: requestGate.status || 'planned',
      detail: requestGate.executeReadOnlyProbe ? 'execute' : 'plan-only'
    }
  ];
}

function formatRuntimePolicy(policy) {
  if (!policy) return 'missing';
  return `${policy.scopeKind || 'scope'} / ${policy.mode || 'mode'}`;
}

function selectedSshProfileId() {
  return sshProfileId.value.trim() || state.selectedSshProfileId || '';
}

function activeAwxProviderForKind(kind) {
  const items = asArray(state.awxProviders);
  return items.find((provider) => provider.status === 'active' && provider.defaultKind === kind)
    || items.find((provider) => provider.status === 'active' && provider.defaultKind === 'all')
    || items.find((provider) => provider.status === 'active')
    || items[0]
    || null;
}

const awxApiActionIds = new Set([
  'site-slot.worker-run.awx-sync-plan',
  'site-slot.worker-run.awx-credential-sync',
  'site-slot.worker-run.awx-object-sync',
  'site-slot.worker-run.awx-launch'
]);

const awxApiTokenActionIds = new Set([
  'site-slot.worker-run.awx-credential-sync',
  'site-slot.worker-run.awx-object-sync',
  'site-slot.worker-run.awx-launch'
]);

const awxRuntimeGateDescriptors = [
  {
    featureKey: 'site-slot.awx.credential-sync',
    label: 'Credential Sync',
    envKey: 'AWX_API_CREDENTIAL_SYNC_ENABLED'
  },
  {
    featureKey: 'site-slot.awx.object-sync',
    label: 'Object Sync',
    envKey: 'AWX_API_OBJECT_SYNC_ENABLED'
  },
  {
    featureKey: 'site-slot.awx.launch',
    label: 'AWX Launch',
    envKey: 'AWX_API_LAUNCH_ENABLED'
  }
];

function isAwxApiAction(action) {
  return awxApiActionIds.has(action?.actionId);
}

function awxActionNeedsToken(action) {
  return awxApiTokenActionIds.has(action?.actionId);
}

function awxActionKind() {
  const kind = state.currentPipeline?.summary?.kind || state.currentPipeline?.plan?.kind || awxProviderKind.value;
  return kind === 'domestic' ? 'domestic' : 'oversea';
}

function awxProviderById(providerId) {
  if (!providerId) return null;
  return asArray(state.awxProviders).find((provider) => provider.providerId === providerId) || null;
}

function selectedAwxProviderForAction(action) {
  if (!isAwxApiAction(action)) return null;
  const kind = awxActionKind();
  const selected = awxProviderById(state.awxActionDraft.providerId)
    || awxProviderById(state.selectedAwxProviderId);
  if (selected && (selected.defaultKind === kind || selected.defaultKind === 'all')) return selected;
  return activeAwxProviderForKind(kind);
}

function awxActionDefaultProviderId(action) {
  return selectedAwxProviderForAction(action)?.providerId || blankToNull(awxProviderId.value) || '';
}

function awxActionDefaultTimeout(action, body = {}) {
  const bodyTimeout = positiveNumberOrNull(body.timeoutSeconds);
  if (bodyTimeout) return bodyTimeout;
  const providerTimeout = positiveNumberOrNull(selectedAwxProviderForAction(action)?.requestTimeoutSeconds);
  if (providerTimeout) return providerTimeout;
  return action?.actionId === 'site-slot.worker-run.awx-launch' ? 180 : 120;
}

function prepareAwxActionDraft(action, body = {}) {
  if (!isAwxApiAction(action)) return;
  state.awxActionDraft = {
    providerId: String(body.awxProviderId || body.providerId || awxActionDefaultProviderId(action) || ''),
    token: state.awxActionDraft.token || blankToNull(awxProviderToken.value) || '',
    timeoutSeconds: String(awxActionDefaultTimeout(action, body)),
    waitForCompletion: body.waitForCompletion !== false
  };
}

function awxActionBodyDefaults(action, body) {
  if (!isAwxApiAction(action) || !body || typeof body !== 'object') return body;
  const next = { ...body };
  const providerId = next.awxProviderId || next.providerId || awxActionDefaultProviderId(action);
  if (providerId) next.awxProviderId = providerId;
  if (!positiveNumberOrNull(next.timeoutSeconds)) {
    next.timeoutSeconds = awxActionDefaultTimeout(action, next);
  }
  if (action.actionId === 'site-slot.worker-run.awx-launch' && next.waitForCompletion === undefined) {
    next.waitForCompletion = true;
  }
  return next;
}

function awxActionBodyForExecution(action, body) {
  if (!isAwxApiAction(action)) return body;
  const next = awxActionBodyDefaults(action, body);
  const providerId = blankToNull(state.awxActionDraft.providerId) || awxActionDefaultProviderId(action);
  const timeoutSeconds = positiveNumberOrNull(state.awxActionDraft.timeoutSeconds);
  const token = state.awxActionDraft.token || blankToNull(awxProviderToken.value);
  if (providerId) next.awxProviderId = providerId;
  if (timeoutSeconds) next.timeoutSeconds = timeoutSeconds;
  if (awxActionNeedsToken(action) && token) next.awxToken = token;
  if (action.actionId === 'site-slot.worker-run.awx-launch') {
    next.waitForCompletion = state.awxActionDraft.waitForCompletion !== false;
  }
  return next;
}

async function fetchJson(path, options = {}) {
  requireManagementLogin();
  const method = String(options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.stringify(options.body) : undefined;
  let requestUrl;
  try {
    requestUrl = new URL(String(path || ''), `${normalizedServerBase()}/`);
  } catch {
    throw new Error('Admin API URL is invalid');
  }
  const headers = {
    ...requestHeadersWithoutOpsToken(options.headers),
    ...(body ? { 'content-type': 'application/json' } : {})
  };
  const opsToken = opsTokenForRequest(requestUrl, method);
  if (opsToken) headers['x-mx-ops-token'] = opsToken;
  const usesPersonalSession = await adminSession.prepare(requestUrl, headers, hasAdminOpsToken(requestUrl));
  const url = requestUrl.href;
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body,
      redirect: opsToken || usesPersonalSession ? 'error' : 'follow'
    });
  } catch (error) {
    throw new Error(`Admin API network error: ${url} (${error.message})`);
  }
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error('Admin API returned invalid JSON');
  }
  if (!response.ok) {
    if (opsToken && response.status === 401) { verifiedOpsBinding = null; renderLoginGate(); }
    if (usesPersonalSession) await adminSession.rejected(payload);
    throw Object.assign(new Error(payload && payload.message ? payload.message : `HTTP ${response.status}`), { code: payload?.code, status: response.status });
  }
  return payload;
}

function requestHeadersWithoutOpsToken(input) {
  return Object.fromEntries(Object.entries(input || {})
    .filter(([name]) => name.toLowerCase() !== 'x-mx-ops-token'));
}

function isOpsProtectedInternalRequest(target, method = 'GET') {
  let url;
  try {
    url = target instanceof URL ? target : new URL(target);
  } catch {
    return false;
  }
  const verb = String(method || 'GET').toUpperCase();
  const path = url.pathname;
  if ((verb === 'GET' && path === '/internal/v1/user-center/registration') ||
    (verb === 'POST' && /^\/internal\/v1\/user-center\/registration\/(?:policy|invitations|invitations\/revoke)$/.test(path))) return true;
  if (['GET', 'POST'].includes(verb) && /^\/internal\/v1\/admin\/service-operations\/(?:identity(?:\/validate|\/applications)?|instances|profiles|plans|execute|operations(?:\/[a-f0-9-]{36})?|reconcile)$/.test(path)) return true;
  if (verb === 'GET') {
    return /^\/internal\/v1\/user-center\/(?:roles|users|oversea-entitlements|service-accounts|system-subscriptions)$/.test(path)
      || /^\/internal\/v1\/user-center\/users\/[^/]+\/(?:oversea|oversea\/subscription-link|h2o\/runtime-profile)$/.test(path)
      || /^\/internal\/v1\/sdk\/(?:roles|users|service-accounts)$/.test(path)
      || /^\/internal\/v1\/release-management\/plans(?:\/[^/]+)?$/.test(path)
      || /^\/internal\/v1\/release-artifacts\/[^/]+$/.test(path)
      || path === '/internal/v1/insight-hub/overview'
      || /^\/internal\/v1\/site-slots\/plans(?:\/[^/]+)?$/.test(path)
      || /^\/internal\/v1\/site-slots\/[^/]+\/access-accounts$/.test(path)
      || path === '/internal/v1/admin/oversea'
      || /^\/internal\/v1\/admin\/site-slots\/pipelines\/[^/]+$/.test(path)
      || /^\/internal\/v1\/launcher-network\/leases(?:\/[^/]+)?$/.test(path)
      || /^\/internal\/v1\/launcher-network\/leases\/[^/]+\/activity$/.test(path)
      || /^\/internal\/v1\/launcher-network\/leases\/[^/]+\/traffic-history$/.test(path)
      || /^\/internal\/v1\/launcher-network\/products\/[^/]+\/user-access$/.test(path)
      || /^\/internal\/v1\/launcher-network\/products\/[^/]+\/users\/[^/]+\/access$/.test(path);
  }
  if (verb === 'POST') {
    if (path === '/internal/v1/user-center/system-subscriptions/subscription-link') return true;
    return /^\/internal\/v1\/user-center\/(?:bootstrap|users|users\/import|service-accounts|tokens\/issue|oversea-entitlements\/(?:migrate|rollout)|system-subscriptions\/ensure)$/.test(path)
      || /^\/internal\/v1\/user-center\/system-subscriptions\/sites\/[^/]+\/reveal$/.test(path)
      || /^\/internal\/v1\/user-center\/users\/[^/]+\/(?:password|oversea|h2o\/runtime-profile|oversea\/sync-runtime|oversea\/subscription-link)$/.test(path)
      || /^\/internal\/v1\/sdk\/(?:users|service-accounts)$/.test(path)
      || /^\/internal\/v1\/sdk\/service-accounts\/[^/]+\/credentials\/rotate$/.test(path)
      || path === '/internal/v1/site-slots/plans'
      || /^\/internal\/v1\/site-slots\/[^/]+\/access-accounts$/.test(path)
      || /^\/internal\/v1\/config-center\/site-slot-ssh-profiles(?:\/bootstrap|\/[^/]+\/readiness-probe)?$/.test(path)
      || path === '/internal/v1/admin/actions/execute'
      || /^\/internal\/v1\/admin\/oversea\/[^/]+\/(?:shadow-setup|archive|unarchive|ensure|recover|terminal)$/.test(path)
      || /^\/internal\/v1\/app-center\/apps(?:\/[^/]+)?$/.test(path)
      || /^\/internal\/v1\/release-management\/plans(?:\/[^/]+\/gate)?$/.test(path)
      || path === '/internal/v1/release-artifacts'
      || /^\/internal\/v1\/launcher-network\/leases\/[^/]+\/(?:release|domestic-peer\/sync|domestic-relay\/diagnostics|runtime-observation|internal-direct-peer\/sync)$/.test(path)
      || /^\/internal\/v1\/launcher-network\/products\/[^/]+\/users\/[^/]+\/access$/.test(path)
      || /^\/internal\/v1\/launcher-network\/(?:products\/[^/]+|mihomo\/sites\/[^/]+)$/.test(path);
  }
  if (verb === 'PATCH') {
    return /^\/internal\/v1\/release-management\/plans\/[^/]+$/.test(path);
  }
  return verb === 'DELETE'
    && (
      path === '/internal/v1/user-center/system-subscriptions/subscription-link'
      || /^\/internal\/v1\/user-center\/users\/[^/]+$/.test(path)
      || /^\/internal\/v1\/user-center\/users\/[^/]+\/oversea\/subscription-link$/.test(path)
      || /^\/internal\/v1\/app-center\/apps\/[^/]+$/.test(path)
    );
}

function normalizedInternalServerEndpoint(value = serverInput.value) {
  const base = normalizeServerBaseValue(value) || defaultServerBaseUrl();
  try {
    const url = new URL(base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return { base, origin: url.origin };
  } catch {
    return null;
  }
}

function launcherNetworkServerIdentity(value) {
  const base = normalizeServerBaseValue(value) || defaultServerBaseUrl();
  try {
    return { base, origin: new URL(base).origin };
  } catch {
    return { base, origin: '' };
  }
}

function captureLauncherNetworkRequestScope() {
  return {
    base: state.launcherNetworkServerBase,
    origin: state.launcherNetworkServerOrigin,
    generation: state.launcherNetworkRequestGeneration
  };
}

function isLauncherNetworkRequestScopeCurrent(requestScope) {
  return Boolean(requestScope)
    && requestScope.base === state.launcherNetworkServerBase
    && requestScope.origin === state.launcherNetworkServerOrigin
    && requestScope.generation === state.launcherNetworkRequestGeneration;
}

function launcherProductUserAccessRequestKey(productId, requestScope = captureLauncherNetworkRequestScope()) {
  return `${requestScope.generation}:${requestScope.origin}:${requestScope.base}:${productId}`;
}

function resetMxH2iTopologyRuntimeObservation() {
  state.mxH2iTopologyRuntimeObservation = {
    leaseId: null,
    productId: null,
    loading: false,
    error: null,
    samples: [],
    requestSequence: Number(state.mxH2iTopologyRuntimeObservation?.requestSequence || 0) + 1
  };
}

function resetMxH2iTopologyTrafficHistory() {
  state.mxH2iTopologyTrafficHistory = {
    leaseId: null,
    productId: null,
    loading: false,
    error: null,
    history: null,
    requestSequence: Number(state.mxH2iTopologyTrafficHistory?.requestSequence || 0) + 1
  };
}

function synchronizeLauncherNetworkServerScope(value) {
  const next = launcherNetworkServerIdentity(value);
  if (next.base === state.launcherNetworkServerBase && next.origin === state.launcherNetworkServerOrigin) return false;
  const hadLauncherNetworkView = asArray(state.launcherProducts).length > 0
    || asArray(state.launcherLeases).length > 0
    || Boolean(state.mxH2iLeaseDrawer);
  state.launcherNetworkServerBase = next.base;
  state.launcherNetworkServerOrigin = next.origin;
  state.launcherNetworkRequestGeneration += 1;
  state.appCenterApps = [];
  state.appCenterAppsError = '连接地址已变化，请刷新应用目录。';
  state.workbenchCatalogLoadedAt = null;
  state.launcherProducts = [];
  state.launcherProductsError = null;
  state.launcherLeases = [];
  state.launcherLeasesError = null;
  state.launcherProductUserAccessByProduct = {};
  state.launcherProductUserAccessErrors = {};
  state.mxH2iProductUserAccess = null;
  state.mxH2iProductUserAccessError = null;
  resetMxH2iTopologyRuntimeObservation();
  resetMxH2iTopologyTrafficHistory();
  launcherProductUserAccessRequests.clear();
  state.anonymousPolicyBusyProductId = null;
  state.anonymousPolicyFeedback = null;
  state.mxH2iAnonymousQuickConfirmation = null;
  if (state.mxH2iLeaseDrawer) closeMxH2iLeaseDrawer({ restoreFocus: false });
  if (hadLauncherNetworkView
    && state.activeView === 'app-center'
    && state.activeAppNode === MX_H2I_PRODUCT_ID
    && state.mxH2iSurface === 'dashboard') renderSelectedAppDetail();
  return true;
}

function clearOpsToken() {
  if (opsTokenInput) opsTokenInput.value = '';
  opsTokenBinding = null;
  verifiedOpsBinding = null;
  setOpsTokenFeedback();
  clearSystemSubscriptionSecrets();
}

function setOpsTokenFeedback(kind = '', message = '') {
  if (!opsTokenFeedback) return;
  opsTokenFeedback.textContent = message;
  opsTokenFeedback.dataset.kind = kind;
  opsTokenFeedback.hidden = !message;
}

async function applyOpsToken() {
  if (opsTokenApply.disabled) return;
  // Read the field explicitly: autofill may not dispatch an input event.
  bindOpsTokenToCurrentServer();
  const binding = opsTokenBinding;
  if (!binding) {
    setOpsTokenFeedback('error', '请填写有效的 MX Server 和 Internal Ops Token。');
    return;
  }
  opsTokenApply.disabled = true;
  opsTokenApply.textContent = '应用中';
  setOpsTokenFeedback('', '正在验证 Token…');
  try {
    const mode = await adminSession.opsLoginMode();
    if (opsTokenBinding !== binding || clearOpsTokenIfServerBaseChanged()) return;
    if (mode === 'session') {
      await adminSession.signInWithOps(binding.token);
      if (opsTokenBinding !== binding || clearOpsTokenIfServerBaseChanged()) return;
      clearOpsToken();
      renderLoginGate();
      await refreshAdmin();
      return;
    }
    const response = await fetch(`${normalizedServerBase()}/internal/v1/user-center/roles`, {
      headers: { 'x-mx-ops-token': binding.token }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok || !Array.isArray((await response.json()).roles)) throw new Error('Token 验证失败');
    if (opsTokenBinding !== binding) return;
    verifiedOpsBinding = binding;
    renderLoginGate();
    state.userCenter.feedback = null;
    const refreshed = await refreshAdmin();
    if (opsTokenBinding !== binding) return;
    setOpsTokenFeedback(
      refreshed ? 'success' : 'error',
      refreshed ? 'Token 已应用，管理数据已刷新。' : 'Token 已验证，但管理数据刷新失败，请重试。'
    );
  } catch (error) {
    if (opsTokenBinding !== binding) return;
    if (error?.code === 'ops_login_disabled') clearOpsToken();
    setOpsTokenFeedback('error', ['sso_unavailable', 'ops_login_disabled'].includes(error?.code)
      ? error.message : '应用失败，请检查 Token、MX Server 和网络后重试。');
  } finally {
    opsTokenApply.disabled = false;
    opsTokenApply.textContent = '应用';
  }
}

function clearSystemSubscriptionSecrets() {
  state.userCenter.systemSubscriptionSecrets = {};
  state.userCenter.systemSubscriptionSecretGeneration += 1;
  state.userCenter.systemSubscriptionBusy = false;
  state.userCenter.systemSubscriptionFeedback = null;
  if (state.userCenter.drawer?.mode === 'system-subscriptions') renderUserEditorDrawer();
}

function bindOpsTokenToCurrentServer() {
  setOpsTokenFeedback();
  const token = String(opsTokenInput?.value || '').trim();
  if (!token) {
    opsTokenBinding = null;
    clearSystemSubscriptionSecrets();
    return;
  }
  const endpoint = normalizedInternalServerEndpoint();
  if (!endpoint) {
    clearOpsToken();
    return;
  }
  const nextBinding = {
    token,
    serverBase: endpoint.base,
    origin: endpoint.origin
  };
  if (
    !opsTokenBinding
    || opsTokenBinding.token !== nextBinding.token
    || opsTokenBinding.serverBase !== nextBinding.serverBase
    || opsTokenBinding.origin !== nextBinding.origin
  ) {
    clearSystemSubscriptionSecrets();
  }
  opsTokenBinding = nextBinding;
}

function clearOpsTokenIfServerBaseChanged() {
  const token = String(opsTokenInput?.value || '').trim();
  if (!token && !opsTokenBinding) return false;
  const endpoint = normalizedInternalServerEndpoint();
  if (
    !opsTokenBinding
    || !endpoint
    || endpoint.base !== opsTokenBinding.serverBase
    || endpoint.origin !== opsTokenBinding.origin
  ) {
    clearOpsToken();
    return true;
  }
  return false;
}

function opsTokenForRequest(requestUrl, method) {
  const token = String(opsTokenInput?.value || '').trim();
  const endpoint = normalizedInternalServerEndpoint();
  if (
    !token
    || !opsTokenBinding
    || token !== opsTokenBinding.token
    || !endpoint
    || endpoint.base !== opsTokenBinding.serverBase
    || endpoint.origin !== opsTokenBinding.origin
  ) {
    if (token || opsTokenBinding) clearOpsToken();
    return '';
  }
  if (requestUrl.origin !== opsTokenBinding.origin) return '';
  return isOpsProtectedInternalRequest(requestUrl, method) ? token : '';
}

function setServerBaseInputValue(value) {
  const next = normalizeServerBaseValue(value || defaultServerBaseUrl());
  if (serverInput.value !== next) {
    serverInput.value = next;
  }
  synchronizeLauncherNetworkServerScope(next);
  clearOpsTokenIfServerBaseChanged();
}

function normalizedServerBase() {
  const raw = normalizeServerBaseValue(serverInput.value);
  return raw || defaultServerBaseUrl();
}

function isK8sInternalServiceBaseUrl(value) {
  const raw = normalizeServerBaseValue(value);
  if (!raw) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return host.endsWith('.svc.cluster.local') || host.endsWith('.svc') || host.includes('.svc.');
  } catch {
    return false;
  }
}

function normalizeWorkerBaseValue(value) {
  const raw = normalizeServerBaseValue(value);
  if (!raw || isK8sInternalServiceBaseUrl(raw)) return '';
  return raw;
}

function defaultWorkerInternalBaseUrl() {
  // Admin-triggered workers are spawned beside the Internal API process.
  // Use loopback by default so the worker does not depend on WG, LAN, or K8s DNS.
  return LOCAL_SERVER_BASE_URL;
}

function workerInternalBaseUrl() {
  const raw = normalizeWorkerBaseValue(sshProfileWorkerInternalUrl?.value);
  return raw || defaultWorkerInternalBaseUrl();
}

function overseaCallbackBaseUrlFromForm() {
  const raw = normalizeServerBaseValue(sshProfileOverseaCallbackUrl?.value);
  return raw || null;
}

function renderStatus(status) {
  const error = currentAdminAccessError();
  if (error) {
    const access = adminAccessPresentation(error);
    setConnection(access.health === 'failed' ? 'error' : 'idle', access.connection, access.title);
    return;
  }
  if (status.connectionState === 'error') {
    setConnection('error', 'Missing service', 'Service required');
    return;
  }
  setConnection('idle', 'Ready', status.service && status.service.installed ? 'Service installed' : 'Waiting for service');
}

function setConnection(stateName, label, description) {
  stateChip.textContent = label;
  stateChip.dataset.state = stateName;
  platformStatus.textContent = description;
}

function renderPrimaryNav() {
  for (const group of navGroups) {
    group.classList.remove('is-active');
  }
  for (const tab of tabs) {
    const active = primaryNavTabIsActive(tab);
    tab.classList.toggle('is-active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
    const group = tab.closest('.nav-group');
    if (active && group) group.classList.add('is-active');
    if (tab.dataset.view === 'admin') {
      const menuName = workspaceGroupForAdminNav(adminNavFromElement(tab));
      const collapsed = adminNavIsCollapsed(menuName)
        || state.activeView !== 'admin'
        || activeAdminWorkspaceGroup() !== menuName;
      tab.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      tab.setAttribute('aria-controls', 'admin-subnav');
      tab.closest('.nav-group')?.classList.toggle('is-group-collapsed', collapsed);
      const disclosure = tab.querySelector('.nav-disclosure');
      if (disclosure) disclosure.textContent = collapsed ? '⌄' : '⌃';
    }
  }
}

function renderAdminShell() {
  renderInspectorChrome();
  renderPrimaryNav();
  renderAdminSubnav();
  const menu = workspaceGroupMeta[activeAdminWorkspaceGroup()];
  if (adminHeading) adminHeading.textContent = menu.heading;
  renderAdminSectionHeadings();
  renderWorkspaceTopbar();
  for (const section of adminSections) {
    const active = section.id === `admin-section-${state.adminSection}`;
    section.classList.toggle('is-active', active);
    section.hidden = !active;
  }
  if (state.activeView === 'admin' && state.adminSection === 'services') serviceOperationsPanel.show();
  if (state.adminSection === 'deployment') {
    const label = deploymentKindLabel(state.deploymentKind);
    deploymentTitle.textContent = `${label} Deployment`;
    deploymentSubtitle.textContent = deploymentKindSubtitle(state.deploymentKind);
    if (state.deploymentKind === 'domestic' || state.deploymentKind === 'oversea') {
      syncSshProfileFormForDeploymentKind(state.deploymentKind);
    }
  }
}

function deploymentKindLabel(kind) {
  if (kind === 'internal') return 'Internal';
  return kind === 'domestic' ? 'Domestic' : 'Oversea';
}

function deploymentKindSubtitle(kind) {
  if (kind === 'internal') return 'Internal runtime host 安装 service peer，作为 10.88.88.88 接入 Domestic WG relay。';
  return kind === 'domestic'
    ? 'Domestic 负责 WG relay、H2I proxy、Internal DNS 可达性和缓存/观测转发。'
    : 'Oversea 负责 Docker hysteria2、site-agent、runner-worker；mihomo authority 留在 Internal。';
}

function renderInspectorChrome() {
  if (!adminConsole || !adminInspector || !inspectorToggle) return;
  const identityWorkspace = state.adminSection === 'foundations' && state.adminSubsection === 'identity-applications';
  document.getElementById('view-admin').classList.toggle('is-identity-workspace', identityWorkspace);
  adminConsole.classList.toggle('is-identity-workspace', identityWorkspace);
  adminConsole.classList.toggle('is-services-workspace', state.adminSection === 'services');
  adminConsole.classList.toggle('is-directory-workspace', state.adminSection === 'foundations' && ['user-center', 'rbac', 'release', 'dns'].includes(state.adminSubsection));
  adminConsole.classList.toggle('is-inspector-collapsed', state.inspectorCollapsed);
  adminInspector.classList.toggle('is-collapsed', state.inspectorCollapsed);
  inspectorToggle.setAttribute('aria-expanded', state.inspectorCollapsed ? 'false' : 'true');
  inspectorToggle.setAttribute('aria-label', state.inspectorCollapsed ? 'Expand inspector' : 'Collapse inspector');
  inspectorToggle.setAttribute('title', state.inspectorCollapsed ? 'Expand inspector' : 'Collapse inspector');
  inspectorToggle.textContent = state.inspectorCollapsed ? '←' : '→';
}

function renderAdminSubnav() {
  if (!adminSubnav) return;
  const displayMenuName = state.hoverAdminMenu || activeAdminWorkspaceGroup();
  const flyout = state.sidebarCollapsed;
  const visible = state.activeView === 'admin' || Boolean(state.hoverAdminMenu);
  const collapsed = !flyout && adminNavIsCollapsed(displayMenuName);
  const menu = workspaceGroupMeta[displayMenuName] || workspaceGroupMeta.operations;
  const anchor = tabs.find((tab) => tab.dataset.view === 'admin' && workspaceGroupForAdminNav(adminNavFromElement(tab)) === displayMenuName);
  if (anchor && adminSubnav.previousElementSibling !== anchor) {
    anchor.insertAdjacentElement('afterend', adminSubnav);
  }
  if (anchor) {
    adminSubnav.style.setProperty('--admin-subnav-top', `${anchor.offsetTop}px`);
  }
  adminSubnav.hidden = !visible || collapsed;
  adminSubnav.dataset.menu = displayMenuName;
  adminSubnav.dataset.flyout = flyout ? 'true' : 'false';
  adminSubnav.setAttribute('aria-label', `${menu.heading} modules`);
  adminSubnav.classList.toggle('is-collapsed', collapsed);
  for (const tab of tabs.filter((item) => item.dataset.view === 'admin')) {
    tab.setAttribute('aria-expanded', tab === anchor && visible && !collapsed ? 'true' : 'false');
  }
  if (adminSubnavKicker) adminSubnavKicker.textContent = menu.kicker;
  if (adminSubnavTitle) adminSubnavTitle.textContent = menu.title;
  for (const tab of adminModuleTabs) {
    const menuName = tab.dataset.adminMenu || 'operations';
    const section = tab.dataset.adminSection || 'deployment';
    const kind = tab.dataset.deploymentKind || '';
    const subsection = tab.dataset.adminSubsection || 'overview';
    tab.hidden = workspaceGroupForAdminNav(adminNavFromElement(tab)) !== displayMenuName;
    tab.classList.toggle(
      'is-active',
      displayMenuName === activeAdminWorkspaceGroup()
        && menuName === state.adminMenu
        && section === state.adminSection
        && (section !== 'deployment' || kind === state.deploymentKind)
        && subsection === state.adminSubsection
    );
  }
  if (adminSubnavItems) adminSubnavItems.hidden = false;
}

function renderAdminSectionHeadings() {
  const foundationMeta = internalSubsectionMeta[state.adminSubsection] || internalSubsectionMeta.overview;
  if (foundationHeading) foundationHeading.textContent = foundationMeta.title;
  if (foundationSubtitle) foundationSubtitle.textContent = foundationMeta.subtitle;
  const evidenceMeta = evidenceSubsectionMeta[state.adminSubsection] || evidenceSubsectionMeta.overview;
  if (evidenceHeading) evidenceHeading.textContent = evidenceMeta.title;
  if (evidenceSubtitle) evidenceSubtitle.textContent = evidenceMeta.subtitle;
}

function activePipelineForCurrentDeployment(pipelines) {
  const kind = deploymentPipelineKind();
  const sites = deploymentSites(pipelines, kind);
  const selectedSite = state.selectedSiteId
    ? sites.find((site) => site.siteId === state.selectedSiteId) || null
    : null;
  const preferredSite = preferredDeploymentSite(sites, kind);
  if (shouldPromotePreferredDeploymentSite(selectedSite, preferredSite, kind)) {
    return preferredSite?.activePipeline || null;
  }
  return selectedSite?.activePipeline || preferredSite?.activePipeline || null;
}

function activePipelineForSite(pipelines, kind, siteId) {
  if (!siteId) return null;
  const pipelineKind = deploymentPipelineKind(kind);
  return deploymentSites(pipelines, pipelineKind)
    .find((site) => site.siteId === siteId)?.activePipeline || null;
}

function selectedOrActivePipelineForCurrentDeployment(pipelines) {
  const kind = deploymentPipelineKind();
  const selected = state.selectedPlanId
    ? asArray(pipelines).find((pipeline) => pipeline.kind === kind && pipeline.planId === state.selectedPlanId)
    : null;
  const active = activePipelineForCurrentDeployment(pipelines);
  if (shouldReplaceSelectedHistoryPipeline(selected, active)) {
    return active;
  }
  const preferredSite = preferredDeploymentSite(deploymentSites(pipelines, kind), kind);
  if (
    selected
    && !(kind === 'domestic' && isSmokeDeploymentSite(selected.siteId) && preferredSite && !isSmokeDeploymentSite(preferredSite.siteId))
  ) {
    return selected;
  }
  return active;
}

function shouldReplaceSelectedHistoryPipeline(selected, active) {
  return Boolean(
    selected
    && active
    && selected.planId !== active.planId
    && selected.siteId === active.siteId
    && isFailedOrRollbackPipeline(selected)
    && !isFailedOrRollbackPipeline(active)
  );
}

function deploymentPipelineKind(kind = state.deploymentKind) {
  return kind === 'internal' ? 'domestic' : kind;
}

function isSmokeDeploymentSite(siteId) {
  return String(siteId || '').toLowerCase().includes('smoke');
}

function deploymentSiteSortPriority(site, kind) {
  if (kind !== 'domestic') return 0;
  const siteId = String(site?.siteId || '');
  if (siteId === 'domestic-main') return 0;
  return isSmokeDeploymentSite(siteId) ? 2 : 1;
}

function preferredDeploymentSite(sites, kind) {
  const items = asArray(sites);
  if (kind !== 'domestic') return items[0] || null;
  return items.find((site) => site.siteId === 'domestic-main')
    || items.find((site) => !isSmokeDeploymentSite(site.siteId))
    || items[0]
    || null;
}

function shouldPromotePreferredDeploymentSite(selectedSite, preferredSite, kind) {
  if (!preferredSite) return false;
  if (!selectedSite) return true;
  if (kind !== 'domestic') return false;
  return isSmokeDeploymentSite(selectedSite.siteId) && !isSmokeDeploymentSite(preferredSite.siteId);
}

function deploymentSites(pipelines, kind) {
  const bySite = new Map();
  for (const pipeline of asArray(pipelines).filter((item) => item.kind === kind)) {
    const site = bySite.get(pipeline.siteId) || {
      siteId: pipeline.siteId,
      kind,
      pipelines: [],
      activePipeline: null,
      latestPipeline: null
    };
    site.pipelines.push(pipeline);
    site.latestPipeline = latestPipeline([site.latestPipeline, pipeline].filter(Boolean));
    site.activePipeline = chooseOperationalPipeline(site.pipelines);
    bySite.set(site.siteId, site);
  }
  return [...bySite.values()].sort((left, right) => {
    const leftPriority = deploymentSiteSortPriority(left, kind);
    const rightPriority = deploymentSiteSortPriority(right, kind);
    if (leftPriority !== rightPriority) return leftPriority - rightPriority;
    if (left.siteId === state.selectedSiteId) return -1;
    if (right.siteId === state.selectedSiteId) return 1;
    return String(right.latestPipeline?.latestUpdatedAt || '').localeCompare(String(left.latestPipeline?.latestUpdatedAt || ''));
  });
}

function chooseOperationalPipeline(pipelines) {
  const items = asArray(pipelines);
  const latestPassed = latestPipeline(
    items.filter((pipeline) => pipeline.health === 'passed' && !isRollbackPipeline(pipeline))
  );
  const candidates = latestPassed
    ? items.filter((pipeline) => {
      return pipeline.planId === latestPassed.planId
        || String(pipeline.latestUpdatedAt || '').localeCompare(String(latestPassed.latestUpdatedAt || '')) > 0;
    })
    : items;
  const actionable = candidates.filter((pipeline) => {
    const actions = asArray(pipeline.actionHints);
    return actions.some((action) => action.allowed) && !isFailedOrRollbackPipeline(pipeline);
  });
  const openDeployment = candidates.filter((pipeline) => {
    return !isRollbackPipeline(pipeline) && !['passed', 'failed', 'rollback'].includes(pipeline.health);
  });
  const passedDeployment = candidates.filter((pipeline) => pipeline.health === 'passed' && !isRollbackPipeline(pipeline));
  const nonRollback = candidates.filter((pipeline) => !isRollbackPipeline(pipeline));
  const preferred = actionable.length
    ? actionable
    : openDeployment.length
      ? openDeployment
      : passedDeployment.length
        ? passedDeployment
        : nonRollback.length
          ? nonRollback
          : items;
  return preferred
    .slice()
    .sort((left, right) => pipelineOperationalScore(right) - pipelineOperationalScore(left)
      || String(right.latestUpdatedAt || '').localeCompare(String(left.latestUpdatedAt || '')))[0] || null;
}

function isRollbackPipeline(pipeline) {
  const stage = String(pipeline?.currentStage || '');
  return pipeline?.health === 'rollback' || stage.startsWith('rollback-');
}

function isFailedOrRollbackPipeline(pipeline) {
  return pipeline?.health === 'failed' || isRollbackPipeline(pipeline);
}

function pipelineFailureSummaryObject(pipelineOrSummary) {
  const summary = pipelineOrSummary?.summary || pipelineOrSummary || {};
  const failure = summary.failureSummary || null;
  return failure && typeof failure === 'object' ? failure : null;
}

function renderPipelineFailureSummary(pipelineOrSummary, options = {}) {
  const failure = pipelineFailureSummaryObject(pipelineOrSummary);
  if (!failure) return '';
  const label = failure.stepId || failure.phase || 'failed step';
  const status = failure.status || 'failed';
  const classes = ['pipeline-failure-summary'];
  if (options.compact) classes.push('is-compact');
  return `
    <div class="${classes.join(' ')}" data-status="${escapeHtml(status)}">
      <strong>${escapeHtml(label)} ${escapeHtml(status)}</strong>
      <span>${escapeHtml(failure.message || 'worker step failed')}</span>
    </div>
  `;
}

function latestPipeline(pipelines) {
  return asArray(pipelines)
    .slice()
    .sort((left, right) => String(left?.latestUpdatedAt || '').localeCompare(String(right?.latestUpdatedAt || '')))
    .pop() || null;
}

function pipelineOperationalScore(pipeline) {
  const stageScore = {
    'worker-report': 70,
    'worker-job': 90,
    'runner-session': 80,
    execution: 60,
    plan: 40,
    'rollback-report': 10,
    'rollback-execution': 20
  }[pipeline.currentStage] || 0;
  return stageScore + Math.min(pipelineObjectCount(pipeline), 10);
}

function pipelineObjectCount(pipeline) {
  const counts = pipeline?.counts || {};
  return Number(counts.executions || 0)
    + Number(counts.runnerSessions || 0)
    + Number(counts.workerJobs || 0)
    + Number(counts.workerReports || 0)
    + Number(counts.rollbackExecutions || 0)
    + Number(counts.rollbackReports || 0);
}

function renderDeploymentWorkbench(pipelines) {
  if (state.deploymentKind === 'internal') {
    renderInternalPeerWorkbench(pipelines);
    return;
  }
  if (state.deploymentKind === 'oversea') {
    renderOverseaWorkbench(pipelines);
    return;
  }
  const sites = deploymentSites(pipelines, state.deploymentKind);
  deploymentSiteCount.textContent = `${sites.length} sites`;
  const selectedSite = state.selectedSiteId
    ? sites.find((item) => item.siteId === state.selectedSiteId) || null
    : null;
  const preferredSite = preferredDeploymentSite(sites, state.deploymentKind);
  if (shouldPromotePreferredDeploymentSite(selectedSite, preferredSite, state.deploymentKind)) {
    state.selectedSiteId = preferredSite.siteId;
    state.selectedPlanId = null;
  } else if (!state.selectedSiteId && preferredSite) {
    state.selectedSiteId = preferredSite.siteId;
  }
  const site = sites.find((item) => item.siteId === state.selectedSiteId) || preferredSite || sites[0] || null;
  if (!site?.activePipeline) {
    siteWorkbench.innerHTML = `<div class="empty-state">No ${escapeHtml(state.deploymentKind)} site yet</div>`;
    renderInspector();
    return;
  }
  syncSshProfileFormToSelectedSite(site.siteId, site.kind);
  const pipeline = hydratePipelineForWorkbench(site.activePipeline);
  siteWorkbench.innerHTML = `
    <section class="site-hero">
      <div>
        <span class="site-kind">${escapeHtml(site.kind)}</span>
        <h4>${escapeHtml(site.siteId)}</h4>
        <p>${escapeHtml(siteDescription(site.kind))}</p>
      </div>
      <span class="health-chip" data-health="${escapeHtml(pipeline.health)}">${escapeHtml(pipeline.health)}</span>
    </section>
    <div class="site-facts">
      <span><strong>${escapeHtml(pipeline.currentStage)}</strong><small>stage</small></span>
      <span><strong>${escapeHtml(pipeline.latestStatus)}</strong><small>status</small></span>
      <span><strong>${pipelineObjectCount(pipeline)}</strong><small>active objects</small></span>
      <span><strong>${site.pipelines.length}</strong><small>history runs</small></span>
    </div>
    ${renderPipelineFailureSummary(pipeline)}
    ${renderDomesticRelayPanel(site, pipeline)}
    ${renderDomesticRuntimeConfigPanel()}
  `;
  bindDomesticWorkbenchActions(site);
  bindDomesticRuntimeControls(siteWorkbench);
  renderInspector();
}

function renderInternalPeerWorkbench(pipelines) {
  if (state.deploymentKind !== 'internal') {
    renderDeploymentWorkbench(pipelines);
    return;
  }
  const sites = deploymentSites(pipelines, 'domestic');
  deploymentSiteCount.textContent = `${sites.length} domestic relay${sites.length === 1 ? '' : 's'}`;
  const selectedSite = sites.find((item) => item.siteId === state.selectedSiteId) || null;
  const preferredSite = preferredDeploymentSite(sites, 'domestic');
  const passedRealSite = sites.find((item) => item.activePipeline?.health === 'passed' && !isSmokeDeploymentSite(item.siteId))
    || null;
  const passedSite = passedRealSite
    || sites.find((item) => item.activePipeline?.health === 'passed')
    || null;
  const selectedRealSite = selectedSite && !isSmokeDeploymentSite(selectedSite.siteId) ? selectedSite : null;
  const site = passedRealSite
    || selectedRealSite
    || preferredSite
    || (selectedSite?.activePipeline?.health === 'passed' ? selectedSite : null)
    || passedSite
    || selectedSite
    || sites[0]
    || null;
  if (site && state.selectedSiteId !== site.siteId) {
    state.selectedSiteId = site.siteId;
    state.selectedPlanId = null;
  }
  if (!site?.activePipeline) {
    siteWorkbench.innerHTML = '<div class="empty-state">No Domestic relay is ready for Internal service peer handoff</div>';
    renderInspector();
    return;
  }
  const pipeline = hydratePipelineForWorkbench(site.activePipeline);
  if (!state.selectedPlanId) state.selectedPlanId = pipeline.planId;
  scheduleInternalPeerRuntimeStatusRefresh(site, pipeline);
  const detailedPipeline = state.currentPipeline?.summary?.planId === pipeline?.planId ? state.currentPipeline : null;
  const plan = detailedPipeline?.plan || pipeline?.plan || {};
  const materializeAction = domesticWgMaterializeActionFromSummary(pipeline);
  const feedback = state.internalPeer.feedback;
  const result = state.internalPeer.result;
  const endpoint = result?.relay?.publicEndpoint || domesticEndpointFromPlan(plan, pipeline);
  const endpointBlockedReason = endpoint ? domesticEndpointBlockedReason(endpoint) : null;
  const profile = inspectorSshProfile('domestic', site.siteId);
  const canCreatePlan = Boolean(profile?.profileId);
  const runtimeStatus = state.internalPeer.runtimeStatus;
  const applyResult = state.internalPeer.applyResult;
  const keySyncResult = state.internalPeer.keySyncResult;
  const directSettings = internalPeerDirectSettings(pipeline);
  const directUi = internalPeerDirectUiState(directSettings, runtimeStatus);
  const directStatus = directUi.status;
  const directLabel = directUi.label;
  const wgServiceLabel = runtimeStatus?.ownership?.owner === 'host-systemd'
    ? 'host systemd wg-quick / mx-internal-svc'
    : '@qpjoy/electron-core-wireguard / mx-internal-svc';
  const handoffDisabled = state.internalPeer.busy || Boolean(materializeAction) || Boolean(endpointBlockedReason);
  const materializeDisabled = state.internalPeer.materializeBusy || !materializeAction?.allowed || Boolean(endpointBlockedReason);
  const keySyncDisabled = state.internalPeer.syncBusy || Boolean(endpointBlockedReason);
  const hostRunnerOffline = internalPeerHostRunnerOffline(runtimeStatus);
  const installUnavailable = internalPeerInstallUnavailable(runtimeStatus);
  const installDisabled = state.internalPeer.applyBusy || installUnavailable;
  const canEnsureK8sHostRunner = hostRunnerOffline && internalPeerCanEnsureK8sHostRunner(runtimeStatus);
  const hostRunnerEnsureDisabled = state.internalPeer.hostRunnerEnsureBusy || !canEnsureK8sHostRunner;
  const hostRunnerCommand = internalPeerHostRunnerCommand(runtimeStatus);
  const hostRunnerSetupDetail = internalPeerHostRunnerSetupDetail(runtimeStatus);
  const runtimeBlocked = hostRunnerOffline || runtimeStatus?.status === 'blocked' || installUnavailable;
  const runtimeHealthy = runtimeStatus?.status === 'passed';
  const panelStatus = runtimeHealthy
    ? 'passed'
    : endpointBlockedReason
      ? 'blocked'
      : result?.status === 'blocked' && !runtimeStatus
        ? 'blocked'
        : runtimeBlocked
          ? 'blocked'
          : runtimeStatus?.status === 'passed'
            ? 'passed'
            : runtimeStatus?.status === 'ready'
              ? 'ready'
              : result?.status || (pipeline.health === 'passed' ? 'ready' : pipeline.health);
  const handoffHeading = runtimeHealthy
    ? materializeAction
      ? 'Internal service peer running · artifact refresh pending'
      : 'Internal service peer ready'
    : endpointBlockedReason
      ? 'Domestic endpoint required'
      : result?.status === 'ready'
        ? 'handoff ready'
        : result?.status === 'blocked' && !runtimeStatus
          ? 'handoff blocked'
          : runtimeBlocked
            ? 'runtime host blocked'
            : runtimeStatus?.status === 'passed'
              ? 'Internal service peer ready'
              : 'Generate Internal peer handoff';
  const materializeFeedback = materializeAction && !feedback
    ? {
        kind: materializeAction.allowed ? 'warning' : 'error',
        message: runtimeHealthy
          ? 'Running Domestic ↔ Internal WG is healthy; only its control-plane artifact is stale'
          : materializeAction.allowed
            ? 'Refresh the Domestic WG control-plane artifact before generating a new handoff'
            : materializeAction.reason || 'Domestic WG artifact refresh is locked',
        detail: runtimeHealthy
          ? 'Oversea operations do not modify this runtime. Refresh Artifact reuses the current keys and does not sync, apply, or restart WG.'
          : null
      }
    : endpointBlockedReason && !feedback
      ? { kind: 'warning', message: endpointBlockedReason, detail: canCreatePlan ? `Create a new Domestic 2.0 plan from SSH Profile ${profile.profileId}, then Generate Handoff.` : 'Open SSH Access and save the real Domestic public host first.' }
    : hostRunnerOffline && !feedback
      ? { kind: 'warning', message: 'Handoff is ready; install or start the native Internal host runner, then Install / Restart assigns 10.88.88.88.', detail: hostRunnerSetupDetail }
    : null;
  const handoffDescription = runtimeHealthy && materializeAction
    ? '现有 Domestic ↔ Internal WG 已通过运行态检查且保持在线。仅控制面 artifact 待手动刷新；Oversea 操作不会修改密钥、路由、服务或 listener。'
    : materializeAction
      ? 'Domestic WG 控制面 artifact 待刷新；该维护不会自动下发或重启运行中的 WG。'
      : endpointBlockedReason
      ? '当前 Domestic endpoint 仍是模板或本机地址。先用真实公网 IP/DNS 创建新的 Domestic 2.0 plan，或重新 Materialize Domestic WG。'
      : 'Generate Handoff only creates the Internal WG artifact. Ensure the host runner on the Internal host, then Install / Restart enables qp-tunnel-cli egress-on, installs WG, and assigns 10.88.88.88.';
  const displayedFeedback = feedback || materializeFeedback;
  const resultDetail = result || keySyncResult ? formatJson({
    handoff: result ? {
      status: result.status,
      execution: result.execution,
      command: result.command,
      env: result.env,
      config: result.config,
      relay: result.relay,
      blockedReasons: result.blockedReasons || [],
      checks: result.checks || [],
      nextActions: result.nextActions || []
    } : null,
    domesticKeySync: keySyncResult ? {
      status: keySyncResult.status,
      execution: keySyncResult.execution,
      internal: keySyncResult.internal,
      domestic: keySyncResult.domestic,
      warnings: keySyncResult.warnings || [],
      blockedReasons: keySyncResult.blockedReasons || [],
      nextActions: keySyncResult.nextActions || [],
      materialize: keySyncResult.materialize ? {
        status: keySyncResult.materialize.status,
        execution: keySyncResult.materialize.execution,
        endpointChanged: keySyncResult.materialize.endpointChanged,
        clientRefresh: keySyncResult.materialize.clientRefresh,
        blockedReasons: keySyncResult.materialize.blockedReasons || []
      } : null
    } : null
  }) : '';
  const runtimeDetail = runtimeStatus || applyResult ? formatJson({
    runtimeStatus,
    applyResult
  }) : '';
  siteWorkbench.innerHTML = `
    <section class="site-hero">
      <div>
        <span class="site-kind">Internal service peer</span>
        <h4>mx-internal-service-peer</h4>
        <p>${escapeHtml(site.siteId)} supplies the relay endpoint; Internal runtime host receives 10.88.88.88 after Install / Restart.</p>
      </div>
      <span class="health-chip" data-health="${escapeHtml(panelStatus)}">${escapeHtml(panelStatus)}</span>
    </section>
    <div class="site-facts">
      <span><strong>10.88.88.88</strong><small>Internal service IP</small></span>
      <span><strong>10.88.0.1</strong><small>Domestic relay IP</small></span>
      <span><strong>${escapeHtml(endpoint || 'host:51280')}</strong><small>WG endpoint</small></span>
      <span><strong>${escapeHtml(directSettings.endpoint || `${directSettings.listenPort}/listener`)}</strong><small>H2I direct</small></span>
    </div>
    <section class="internal-peer-panel" data-status="${escapeHtml(panelStatus)}">
      <div class="domestic-relay-head">
        <div>
          <span class="site-kind">Runtime host handoff</span>
          <strong>${escapeHtml(handoffHeading)}</strong>
          <p>${escapeHtml(handoffDescription)}</p>
        </div>
        <div class="domestic-relay-actions">
          ${materializeAction ? `<button class="primary-button" type="button" data-internal-peer-materialize ${materializeDisabled ? 'disabled' : ''} title="${escapeHtml(endpointBlockedReason || materializeAction.reason || 'Rebuild the control-plane artifact without applying or restarting WG')}">${state.internalPeer.materializeBusy ? 'Refreshing Artifact' : 'Refresh Domestic Artifact'}</button>` : ''}
          ${endpointBlockedReason ? `<button class="primary-button" type="button" data-internal-peer-create-plan ${canCreatePlan && !state.sshPlanBusy ? '' : 'disabled'}>${state.sshPlanBusy ? 'Creating' : 'New 2.0 Plan'}</button>` : ''}
          <button class="primary-button" type="button" data-internal-peer-handoff ${handoffDisabled ? 'disabled' : ''} title="${escapeHtml(materializeAction ? 'Materialize Domestic WG first' : endpointBlockedReason || 'Generate Internal peer handoff')}">${state.internalPeer.busy ? 'Generating' : 'Generate Handoff'}</button>
          <button class="secondary-button" type="button" data-internal-peer-sync-domestic-key ${keySyncDisabled ? 'disabled' : ''} title="${escapeHtml(endpointBlockedReason || 'Sync Domestic mx-domestic Internal peer key with the current Internal runtime key')}">${state.internalPeer.syncBusy ? 'Syncing' : 'Sync Domestic WG Key'}</button>
          ${hostRunnerOffline
            ? canEnsureK8sHostRunner
              ? `<button class="primary-button" type="button" data-internal-peer-host-runner-ensure ${hostRunnerEnsureDisabled ? 'disabled' : ''} title="Create or update the k8s host-runner fallback DaemonSet">${state.internalPeer.hostRunnerEnsureBusy ? 'Ensuring' : 'Ensure K8s Fallback'}</button>`
              : `<button class="secondary-button" type="button" data-internal-peer-native-runner-guide title="Show native host runner setup command">Native Runner Setup</button>`
            : `<button class="primary-button" type="button" data-internal-peer-apply ${installDisabled ? 'disabled' : ''} title="${escapeHtml(installUnavailable ? 'Runtime install is not ready' : 'Install or restart Internal service peer')}">${state.internalPeer.applyBusy ? 'Installing' : 'Install / Restart'}</button>`}
          <button class="secondary-button" type="button" data-internal-peer-status ${state.internalPeer.statusBusy ? 'disabled' : ''}>${state.internalPeer.statusBusy ? 'Checking' : 'Refresh Status'}</button>
          <button class="secondary-button" type="button" data-internal-open-domestic>Open Domestic</button>
        </div>
      </div>
      <div class="internal-peer-direct-control" data-status="${escapeHtml(directStatus)}">
        <label class="admin-switch" title="Enable Internal as an H2I direct WireGuard listener">
          <input type="checkbox" data-internal-peer-direct-enabled ${directSettings.enabled ? 'checked' : ''} ${state.internalPeer.directModeBusy ? 'disabled' : ''} />
          <span class="admin-switch-track"></span>
        </label>
        <div>
          <strong>H2I direct listener</strong>
          <p>${escapeHtml(directUi.detail)}</p>
        </div>
        <span class="health-chip" data-health="${escapeHtml(directStatus === 'disabled' ? 'ready' : directStatus)}">${escapeHtml(directLabel)}</span>
      </div>
      <div class="domestic-relay-grid">
        <span><small>WG service</small><strong>${escapeHtml(wgServiceLabel)}</strong></span>
        <span data-status="${escapeHtml(directStatus === 'disabled' ? 'ready' : directStatus)}"><small>direct listener</small><strong>${escapeHtml(directUi.gridValue)}</strong></span>
        <span><small>native runner command</small><strong>${escapeHtml(hostRunnerCommand)}</strong></span>
        <span><small>apply artifact</small><strong>artifacts/site-slots/domestic/mx-internal-service-peer-apply.sh</strong></span>
        <span><small>config artifact</small><strong>artifacts/site-slots/domestic/mx-internal-service-peer.conf</strong></span>
        <span><small>runtime route</small><strong>10.88.0.1/32 + 10.88/16 via mx-internal-svc</strong></span>
        <span><small>verification</small><strong>wg active + handshake + Domestic healthz</strong></span>
      </div>
      ${displayedFeedback ? `<div class="action-feedback" data-kind="${escapeHtml(displayedFeedback.kind)}"><strong>${escapeHtml(displayedFeedback.message)}</strong>${displayedFeedback.detail ? `<pre>${escapeHtml(displayedFeedback.detail)}</pre>` : ''}</div>` : ''}
      ${renderInternalPeerRuntimeStatus(runtimeStatus, applyResult)}
      ${resultDetail ? `<pre class="internal-peer-result">${escapeHtml(resultDetail)}</pre>` : ''}
      ${runtimeDetail ? `<pre class="internal-peer-result">${escapeHtml(runtimeDetail)}</pre>` : ''}
    </section>
  `;
  bindInternalPeerWorkbenchActions(site, pipeline);
  renderInspector();
}

function internalPeerDirectSettings(pipeline = null) {
  const summary = pipeline?.domesticWireGuard || {};
  const override = state.internalPeer.directEnabledOverride;
  const backendEnabled = typeof summary.internalDirectEnabled === 'boolean' ? summary.internalDirectEnabled : null;
  const enabled = typeof override === 'boolean'
    ? override
    : typeof backendEnabled === 'boolean'
      ? backendEnabled
      : true;
  const listenPort = Number(summary.internalDirectListenPort || 51280) || 51280;
  return {
    enabled,
    backendEnabled,
    endpoint: typeof summary.internalDirectEndpoint === 'string' ? summary.internalDirectEndpoint : '',
    listenPort,
    internalServiceIp: typeof summary.internalServiceIp === 'string' ? summary.internalServiceIp : '10.88.88.88'
  };
}

function internalPeerDirectUiState(directSettings, runtimeStatus = null) {
  if (!directSettings.enabled) {
    return {
      status: 'disabled',
      label: 'relay fallback',
      detail: 'disabled / Domestic relay fallback',
      gridValue: 'disabled'
    };
  }
  const runtime = runtimeStatus?.directListener || null;
  const configuredPort = runtime?.expectedPort || directSettings.listenPort;
  const livePort = runtime?.livePort || null;
  const endpointText = directSettings.endpoint
    ? `endpoint ${directSettings.endpoint}`
    : 'endpoint not published';
  if (runtime?.status === 'blocked') {
    return {
      status: 'blocked',
      label: 'restart required',
      detail: `enabled / ${runtime.summary || `configured ${configuredPort}, live port mismatch`}`,
      gridValue: runtime.summary || `configured ${configuredPort} / live ${livePort || 'unknown'}`
    };
  }
  if (runtime?.status === 'passed') {
    return {
      status: directSettings.endpoint ? 'passed' : 'ready',
      label: directSettings.endpoint ? 'direct ready' : 'relay path ready',
      detail: `enabled / listening ${livePort || configuredPort}, ${endpointText}`,
      gridValue: `ListenPort ${livePort || configuredPort}`
    };
  }
  return {
    status: 'ready',
    label: directSettings.endpoint ? 'direct endpoint ready' : 'relay endpoint pending',
    detail: `enabled / configured ${configuredPort}, ${endpointText}`,
    gridValue: `configured ${configuredPort}`
  };
}

function internalPeerDirectMaterializeOverrides(pipeline = null) {
  const direct = internalPeerDirectSettings(pipeline);
  return {
    internalDirectEnabled: direct.enabled,
    internalDirectListenPort: direct.listenPort,
    ...(direct.endpoint ? { internalDirectEndpoint: direct.endpoint } : {})
  };
}

function bindInternalPeerWorkbenchActions(site, pipeline) {
  const materializeAction = domesticWgMaterializeActionFromSummary(pipeline);
  const directToggle = siteWorkbench.querySelector('[data-internal-peer-direct-enabled]');
  if (directToggle) {
    directToggle.addEventListener('change', (event) => {
      void saveInternalPeerDirectMode(site, pipeline, event.currentTarget.checked === true);
    });
  }
  const materializeButton = siteWorkbench.querySelector('[data-internal-peer-materialize]');
  if (materializeButton) {
    materializeButton.addEventListener('click', () => {
      if (!materializeAction) return;
      void materializeDomesticWgForInternalPeer(site, pipeline, materializeAction);
    });
  }
  const handoffButton = siteWorkbench.querySelector('[data-internal-peer-handoff]');
  if (handoffButton) {
    handoffButton.addEventListener('click', () => {
      if (materializeAction) return;
      void generateInternalPeerHandoff(site, pipeline);
    });
  }
  const syncDomesticKeyButton = siteWorkbench.querySelector('[data-internal-peer-sync-domestic-key]');
  if (syncDomesticKeyButton) {
    syncDomesticKeyButton.addEventListener('click', () => {
      void syncInternalPeerDomesticKey(site, pipeline);
    });
  }
  const createPlanButton = siteWorkbench.querySelector('[data-internal-peer-create-plan]');
  if (createPlanButton) {
    createPlanButton.addEventListener('click', () => {
      syncSshProfileFormToSelectedSite(site.siteId, 'domestic');
      void createPlanFromSshProfile();
    });
  }
  const statusButton = siteWorkbench.querySelector('[data-internal-peer-status]');
  if (statusButton) {
    statusButton.addEventListener('click', () => {
      void refreshInternalPeerRuntimeStatus(site, pipeline);
    });
  }
  const hostRunnerEnsureButton = siteWorkbench.querySelector('[data-internal-peer-host-runner-ensure]');
  if (hostRunnerEnsureButton) {
    hostRunnerEnsureButton.addEventListener('click', () => {
      void ensureInternalPeerHostRunner(site, pipeline);
    });
  }
  const nativeRunnerGuideButton = siteWorkbench.querySelector('[data-internal-peer-native-runner-guide]');
  if (nativeRunnerGuideButton) {
    nativeRunnerGuideButton.addEventListener('click', () => {
      showInternalPeerNativeRunnerGuide();
    });
  }
  const applyButton = siteWorkbench.querySelector('[data-internal-peer-apply]');
  if (applyButton) {
    applyButton.addEventListener('click', () => {
      void installInternalPeerService(site, pipeline);
    });
  }
  const domesticButton = siteWorkbench.querySelector('[data-internal-open-domestic]');
  if (domesticButton) {
    domesticButton.addEventListener('click', () => {
      state.deploymentKind = 'domestic';
      state.adminSubsection = 'domestic';
      state.selectedSiteId = site.siteId;
      state.selectedPlanId = pipeline.planId;
      state.internalPeer.feedback = null;
      renderAdminShell();
      renderAdminDashboard(state.dashboard);
      void refreshPipelineDetail(pipeline.planId);
    });
  }
}

async function syncInternalPeerDomesticKey(site, pipeline) {
  if (state.internalPeer.syncBusy) return;
  state.internalPeer.syncBusy = true;
  state.internalPeer.feedback = { kind: 'info', message: 'Syncing Domestic WG Internal peer key', detail: null };
  state.internalPeer.keySyncResult = null;
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson('/internal/v1/admin/actions/execute', {
      method: 'POST',
      body: {
        actionId: 'site-slot.internal-service-peer.sync-domestic-key',
        path: `/internal/v1/config-center/domestic-wg-secrets/${encodeURIComponent(site.siteId)}/internal-service-peer-sync-domestic-key`,
        body: {
          siteId: site.siteId,
          planId: pipeline.planId,
          confirmDomesticPeerKeySync: true,
          confirmAdoptDomesticRuntimeRelayPublicKey: true,
          requestedBy: 'desktop-admin',
          requestId: `desktop-internal-service-peer-domestic-key-sync-${Date.now()}`
        }
      }
    });
    const syncResult = payload.internalServicePeerDomesticKeySync || null;
    state.internalPeer.keySyncResult = syncResult;
    state.internalPeer.runtimeStatus = payload.internalServicePeerRuntimeStatus || syncResult?.afterStatus || state.internalPeer.runtimeStatus;
    const warnings = Array.isArray(syncResult?.warnings) && syncResult.warnings.length
      ? syncResult.warnings.join('\n')
      : null;
    state.internalPeer.feedback = {
      kind: syncResult?.status === 'passed' ? 'success' : syncResult?.status === 'blocked' || syncResult?.status === 'ready' ? 'warning' : 'error',
      message: syncResult ? `Domestic WG key sync ${syncResult.status}` : 'Domestic WG key sync finished',
      detail: warnings || summarizeActionDetail(payload)
    };
    await refreshAdmin();
    if (pipeline.planId) {
      await refreshPipelineDetail(pipeline.planId);
    }
  } catch (error) {
    state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
  } finally {
    state.internalPeer.syncBusy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

async function saveInternalPeerDirectMode(site, pipeline, enabled) {
  if (state.internalPeer.directModeBusy) return;
  state.internalPeer.directModeBusy = true;
  state.internalPeer.directEnabledOverride = enabled;
  const direct = internalPeerDirectSettings(pipeline);
  state.internalPeer.feedback = {
    kind: 'info',
    message: `${enabled ? 'Enabling' : 'Disabling'} H2I direct listener`,
    detail: null
  };
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson('/internal/v1/config-center/domestic-wg-secrets', {
      method: 'POST',
      body: {
        siteId: site.siteId,
        internalDirectEnabled: enabled,
        internalDirectListenPort: direct.listenPort || 51280,
        requestedBy: 'desktop-admin',
        requestId: `desktop-internal-direct-${enabled ? 'enable' : 'disable'}-${Date.now()}`
      }
    });
    state.internalPeer.feedback = {
      kind: 'success',
      message: `H2I direct listener ${payload.secret?.internalDirectEnabled ? 'enabled' : 'disabled'}`,
      detail: payload.secret?.internalDirectEnabled
        ? [
            `Configured ListenPort ${payload.secret?.internalDirectListenPort || direct.listenPort || 51280}.`,
            'Click Install / Restart to restart mx-internal-svc with the generated WireGuard config.',
            payload.secret?.internalDirectEndpoint
              ? `Endpoint: ${payload.secret.internalDirectEndpoint}`
              : 'Endpoint is not published yet; configure Internal direct endpoint before H clients can bypass Domestic relay.'
          ].join(' ')
        : 'Domestic relay fallback will be used after Install / Restart applies the generated WireGuard config.'
    };
    state.internalPeer.directEnabledOverride = null;
    await refreshAdmin();
    if (pipeline?.planId) await refreshPipelineDetail(pipeline.planId);
  } catch (error) {
    state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
  } finally {
    state.internalPeer.directModeBusy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

async function materializeDomesticWgForInternalPeer(site, pipeline, action) {
  if (state.internalPeer.materializeBusy) return;
  state.internalPeer.materializeBusy = true;
  state.internalPeer.feedback = { kind: 'info', message: 'Refreshing the Domestic WG control-plane artifact without applying runtime changes', detail: null };
  state.internalPeer.result = null;
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson('/internal/v1/admin/actions/execute', {
      method: 'POST',
      body: {
        actionId: action.actionId,
        path: action.path,
        body: materializeActionBodyTemplate(action, internalPeerDirectMaterializeOverrides(pipeline))
      }
    });
    const materialize = payload.domesticWgMaterialize || null;
    state.internalPeer.feedback = {
      kind: materialize?.status === 'passed' ? 'success' : materialize?.status === 'blocked' ? 'warning' : 'error',
      message: materialize ? `Domestic WG artifact refresh ${materialize.status}` : 'Domestic WG artifact refresh finished',
      detail: summarizeActionDetail(payload)
    };
    await refreshAdmin();
    if (pipeline.planId) {
      await refreshPipelineDetail(pipeline.planId);
    }
  } catch (error) {
    state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
  } finally {
    state.internalPeer.materializeBusy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

async function generateInternalPeerHandoff(site, pipeline) {
  if (state.internalPeer.busy) return;
  const materializeAction = domesticWgMaterializeActionFromSummary(pipeline);
  if (materializeAction) {
    state.internalPeer.feedback = {
      kind: 'warning',
      message: 'Materialize Domestic WG before generating handoff',
      detail: materializeAction.reason || null
    };
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
    return;
  }
  const detailedPipeline = state.currentPipeline?.summary?.planId === pipeline?.planId ? state.currentPipeline : null;
  const plan = detailedPipeline?.plan || pipeline?.plan || {};
  const endpoint = domesticEndpointFromPlan(plan, pipeline);
  const endpointBlockedReason = endpoint ? domesticEndpointBlockedReason(endpoint) : null;
  if (endpointBlockedReason) {
    const profile = inspectorSshProfile('domestic', site.siteId);
    state.internalPeer.feedback = {
      kind: 'warning',
      message: endpointBlockedReason,
      detail: profile?.profileId
        ? `Click New 2.0 Plan to use SSH Profile ${profile.profileId}, then Generate Handoff.`
        : 'Open SSH Access and save the real Domestic public host first.'
    };
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
    return;
  }
  state.internalPeer.busy = true;
  state.internalPeer.feedback = { kind: 'info', message: 'Generating Internal service peer handoff', detail: null };
  state.internalPeer.result = null;
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson('/internal/v1/admin/actions/execute', {
      method: 'POST',
      body: {
        actionId: 'site-slot.internal-service-peer.handoff',
        path: `/internal/v1/config-center/domestic-wg-secrets/${encodeURIComponent(site.siteId)}/internal-service-peer-handoff`,
        body: {
          siteId: site.siteId,
          planId: pipeline.planId,
          confirmInternalServicePeerHandoff: true,
          requestedBy: 'desktop-admin',
          requestId: `desktop-internal-service-peer-handoff-${Date.now()}`
        }
      }
    });
    const handoff = payload.internalServicePeerHandoff || null;
    state.internalPeer.result = handoff;
    state.internalPeer.feedback = {
      kind: handoff?.status === 'blocked' ? 'warning' : 'success',
      message: handoff ? `Internal service peer handoff ${handoff.status}` : 'Internal service peer handoff generated',
      detail: summarizeActionDetail(payload)
    };
    if (handoff?.status === 'ready') {
      const statusPayload = await requestInternalPeerRuntimeStatus(site, pipeline);
      state.internalPeer.runtimeStatus = statusPayload.internalServicePeerRuntimeStatus || null;
      if (internalPeerHostRunnerOffline(state.internalPeer.runtimeStatus)) {
        state.internalPeer.feedback = {
          kind: 'warning',
          message: 'Internal handoff is ready; install or start the native host runner, then Install / Restart will enable egress-on and enroll the host WG peer.',
          detail: internalPeerHostRunnerSetupDetail(state.internalPeer.runtimeStatus)
        };
      }
    }
  } catch (error) {
    state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
  } finally {
    state.internalPeer.busy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

function renderInternalPeerRuntimeStatus(runtimeStatus, applyResult) {
  const status = runtimeStatus?.status || 'ready';
  const install = runtimeStatus?.install || {};
  const tools = runtimeStatus?.tools || {};
  const wireGuardCore = runtimeStatus?.wireGuardCore || {};
  const coreAvailable = wireGuardCore.available === true;
  const coreRuntime = wireGuardCore.runtime || {};
  const link = runtimeStatus?.link || {};
  const iface = runtimeStatus?.interface || {};
  const handshake = iface.handshake || {};
  const runtimeTarget = runtimeStatus?.runtimeTarget || {};
  const hostRunner = runtimeTarget.hostRunner || {};
  const hostRunnerOffline = runtimeTarget.mode === 'host-runner-unreachable' || Boolean(hostRunner.error);
  const internalEgress = runtimeStatus?.internalEgress || {};
  const configReadiness = runtimeStatus?.configReadiness || {};
  const directListener = runtimeStatus?.directListener || {};
  const proxy = runtimeStatus?.proxy || {};
  const splitDns = proxy.splitDns || {};
  const applyStatus = applyResult?.status || 'not-run';
  const qpTunnelCliValue = tools.qpTunnelCli?.path
    ? `${tools.qpTunnelCli.path}${tools.qpTunnelCli.version ? ` / ${tools.qpTunnelCli.version}` : ''}`
    : 'required runtime source missing';
  const internalEgressValue = internalEgress.serviceName
    ? `${internalEgress.serviceName} / ${internalEgress.summary || internalEgress.status || 'not checked'}`
    : internalEgress.summary || internalEgress.status || 'not checked';
  const tunnel = wireGuardCore.tunnel || {};
  const daemon = wireGuardCore.daemon || {};
  const serviceValue = hostRunnerOffline
    ? 'not checked'
    : daemon.running
      ? `launchd running${tunnel.realInterfaceName ? ` / ${tunnel.realInterfaceName}` : ''}`
      : tunnel.active
        ? `tunnel active${tunnel.realInterfaceName ? ` / ${tunnel.realInterfaceName}` : ''}`
        : iface.wgShow?.status || 'not checked';
  const serviceStatus = hostRunnerOffline
    ? 'ready'
    : daemon.running || tunnel.active
      ? 'passed'
      : iface.wgShow?.status === 'not-checked'
        ? 'ready'
        : iface.wgShow?.status || wireGuardCore.status || 'ready';
  const rows = [
    { label: 'target', value: runtimeTarget.mode || 'not checked', status: runtimeTarget.mode === 'host-runner' ? 'passed' : hostRunnerOffline || runtimeTarget.mode === 'api-pod' ? 'blocked' : 'ready' },
    { label: 'host runner', value: hostRunner.error || hostRunner.url || hostRunner.startCommand || 'not configured', status: hostRunner.error ? 'blocked' : hostRunner.configured ? 'passed' : 'ready' },
    { label: 'config key', value: hostRunnerOffline ? 'not checked' : configReadiness.summary || configReadiness.privateKey || 'not checked', status: hostRunnerOffline ? 'ready' : configReadiness.status || 'ready' },
    { label: 'wg runtime', value: hostRunnerOffline ? 'not checked' : wireGuardCore.method ? `${wireGuardCore.method} / ${wireGuardCore.source || 'core'}` : 'not checked', status: hostRunnerOffline ? 'ready' : wireGuardCore.status || (coreAvailable ? 'passed' : 'ready') },
    { label: 'core wg', value: hostRunnerOffline ? 'not checked' : coreRuntime.wg?.command || coreRuntime.wg?.error || 'missing', status: hostRunnerOffline ? 'ready' : coreRuntime.wg?.available ? 'passed' : coreAvailable ? 'ready' : 'blocked' },
    { label: 'core wg-quick', value: hostRunnerOffline ? 'not checked' : coreRuntime.wgQuick?.command || coreRuntime.wgQuick?.error || 'missing', status: hostRunnerOffline ? 'ready' : coreRuntime.wgQuick?.available ? 'passed' : coreRuntime.method === 'darwin-userspace' ? 'ready' : 'blocked' },
    { label: 'core wireguard-go', value: hostRunnerOffline ? 'not checked' : coreRuntime.wireGuardGo?.command || coreRuntime.wireGuardGo?.error || (coreRuntime.platform === 'darwin' ? 'missing' : 'not required'), status: hostRunnerOffline ? 'ready' : coreRuntime.platform === 'darwin' ? coreRuntime.wireGuardGo?.available ? 'passed' : 'blocked' : 'ready' },
    { label: 'qp-tunnel-cli', value: hostRunnerOffline ? 'not checked' : qpTunnelCliValue, status: hostRunnerOffline ? 'ready' : tools.qpTunnelCli?.available ? 'passed' : 'blocked' },
    { label: 'internal egress-on', value: hostRunnerOffline ? 'not checked' : internalEgressValue, status: hostRunnerOffline ? 'ready' : internalEgress.status || 'ready' },
    { label: 'service', value: serviceValue, status: serviceStatus },
    { label: 'direct listener', value: hostRunnerOffline ? 'not checked' : directListener.summary || (directListener.expectedPort ? `configured ${directListener.expectedPort}` : 'not configured'), status: hostRunnerOffline ? 'ready' : directListener.status || 'ready' },
    { label: 'handshake', value: hostRunnerOffline ? 'not checked' : handshake.newest?.at || handshake.status || 'not checked', status: hostRunnerOffline ? 'ready' : handshake.status || 'ready' },
    { label: 'proxy bypass', value: hostRunnerOffline ? 'not checked' : Array.isArray(proxy.missingBypass) && proxy.missingBypass.length ? `missing ${proxy.missingBypass.join(',')}` : proxy.clashTunCompatibility || 'not checked', status: hostRunnerOffline ? 'ready' : proxy.status || 'ready' },
    { label: 'split DNS', value: splitDns.authority || 'Internal DNS planned', status: splitDns.status || 'ready' },
    { label: 'Domestic 10.88.0.1', value: hostRunnerOffline ? 'not checked' : link.domesticGatewayPing?.status || link.routeToDomestic?.status || 'not checked', status: hostRunnerOffline ? 'ready' : link.domesticGatewayPing?.status || link.routeToDomestic?.status || 'ready' },
    { label: 'Internal healthz', value: hostRunnerOffline ? 'not checked' : link.internalHealthz?.status || 'not checked', status: hostRunnerOffline ? 'ready' : link.internalHealthz?.status || 'ready' },
    { label: 'install', value: install.available ? `${install.method || 'runtime'} ready` : (install.blockedReasons || []).join('; ') || 'not ready', status: install.available ? 'passed' : 'blocked' },
    { label: 'last apply', value: applyStatus, status: applyStatus === 'passed' ? 'passed' : applyStatus === 'blocked' || applyStatus === 'failed' ? 'blocked' : 'ready' }
  ];
  return `
    <section class="internal-peer-status" data-status="${escapeHtml(status)}">
      <div class="domestic-relay-head">
        <div>
          <span class="site-kind">Execution target</span>
          <strong>${escapeHtml(runtimeStatus?.host?.hostname || 'not checked')}</strong>
          <p>${escapeHtml(runtimeStatus ? `${runtimeTarget.mode || 'runtime'} / ${runtimeStatus.host?.platform || 'host'} / ${runtimeStatus.interfaceName || 'mx-internal-svc'} / checked ${runtimeStatus.checkedAt || '-'}` : 'Refresh to inspect host runner, WireGuard tools, interface, and Domestic path.')}</p>
        </div>
        <span class="health-chip" data-health="${escapeHtml(status)}">${escapeHtml(status)}</span>
      </div>
      <div class="domestic-relay-grid">
        ${rows.map((item) => `
          <span data-status="${escapeHtml(normalizeRuntimeCellStatus(item.status))}">
            <small>${escapeHtml(item.label)}</small>
            <strong title="${escapeHtml(item.value)}">${escapeHtml(item.value)}</strong>
          </span>
        `).join('')}
      </div>
    </section>
  `;
}

function normalizeRuntimeCellStatus(status) {
  if (status === 'passed' || status === 'ready') return status;
  if (status === 'blocked' || status === 'failed' || status === 'missing' || status === 'timeout') return 'blocked';
  return 'ready';
}

function internalPeerHostRunnerOffline(runtimeStatus = null) {
  const runtimeTarget = runtimeStatus?.runtimeTarget || {};
  return runtimeTarget.mode === 'host-runner-unreachable' || Boolean(runtimeTarget.hostRunner?.error);
}

function internalPeerInstallUnavailable(runtimeStatus = null) {
  if (!runtimeStatus?.install) return false;
  return runtimeStatus.install.available === false;
}

function internalPeerHostRunnerCommand(runtimeStatus = null) {
  return runtimeStatus?.runtimeTarget?.hostRunner?.installCommand
    || runtimeStatus?.install?.hostRunnerCommand
    || runtimeStatus?.runtimeTarget?.hostRunner?.startCommand
    || 'bash scripts/manage.sh ops site-slot native-host-runner install 19190';
}

function internalPeerHostRunnerStartCommand(runtimeStatus = null) {
  return runtimeStatus?.runtimeTarget?.hostRunner?.startCommand
    || runtimeStatus?.runtimeTarget?.hostRunner?.legacyForegroundCommand
    || 'bash scripts/manage.sh ops site-slot native-host-runner start 19190';
}

function internalPeerHostRunnerStatusCommand(runtimeStatus = null) {
  return runtimeStatus?.runtimeTarget?.hostRunner?.statusCommand
    || 'bash scripts/manage.sh ops site-slot native-host-runner status 19190';
}

function internalPeerCanEnsureK8sHostRunner(runtimeStatus = null) {
  const hostRunner = runtimeStatus?.runtimeTarget?.hostRunner || {};
  return hostRunner.k8sEnsureAvailable === true
    || (hostRunner.k8sEnsureEnabled === true && hostRunner.k8sFallbackEnabled === true);
}

function internalPeerHostRunnerSetupDetail(runtimeStatus = null) {
  return [
    `Install daemon: ${internalPeerHostRunnerCommand(runtimeStatus)}`,
    `Foreground run: ${internalPeerHostRunnerStartCommand(runtimeStatus)}`,
    `Check status: ${internalPeerHostRunnerStatusCommand(runtimeStatus)}`,
    'Then click Refresh Status, Sync Domestic WG Key if the Internal public key changed, and Install / Restart.'
  ].join('\n');
}

function showInternalPeerNativeRunnerGuide() {
  state.internalPeer.feedback = {
    kind: 'warning',
    message: 'Native Internal host runner is required on the real macOS/Ubuntu host.',
    detail: internalPeerHostRunnerSetupDetail(state.internalPeer.runtimeStatus)
  };
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  renderInspector();
}

async function requestInternalPeerRuntimeStatus(site, pipeline) {
  return fetchJson('/internal/v1/admin/actions/execute', {
    method: 'POST',
    body: {
      actionId: 'site-slot.internal-service-peer.status',
      path: `/internal/v1/config-center/domestic-wg-secrets/${encodeURIComponent(site.siteId)}/internal-service-peer-status`,
      body: {
        siteId: site.siteId,
        planId: pipeline.planId,
        requestedBy: 'desktop-admin',
        requestId: `desktop-internal-service-peer-status-${Date.now()}`
      }
    }
  });
}

function preferredInternalPeerStatusTarget(pipelines) {
  const sites = deploymentSites(pipelines, 'domestic');
  const selectedSite = sites.find((item) => item.siteId === state.selectedSiteId) || null;
  const preferredSite = preferredDeploymentSite(sites, 'domestic');
  const passedRealSite = sites.find((item) => item.activePipeline?.health === 'passed' && !isSmokeDeploymentSite(item.siteId))
    || null;
  const selectedRealSite = selectedSite && !isSmokeDeploymentSite(selectedSite.siteId) ? selectedSite : null;
  const site = passedRealSite
    || selectedRealSite
    || preferredSite
    || selectedSite
    || sites[0]
    || null;
  if (!site?.activePipeline) return null;
  return {
    site,
    pipeline: hydratePipelineForWorkbench(site.activePipeline)
  };
}

function internalPeerRuntimeStatusAgeMs(runtimeStatus = state.internalPeer.runtimeStatus) {
  const checkedAt = Date.parse(runtimeStatus?.checkedAt || '');
  if (!Number.isFinite(checkedAt)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Date.now() - checkedAt);
}

function internalPeerRuntimeStatusMatches(runtimeStatus, site, pipeline) {
  if (!runtimeStatus || !site?.siteId || !pipeline?.planId) return false;
  if (runtimeStatus.siteId && runtimeStatus.siteId !== site.siteId) return false;
  if (runtimeStatus.planId && runtimeStatus.planId !== pipeline.planId) return false;
  return true;
}

function shouldAutoRefreshInternalPeerRuntimeStatus(site, pipeline) {
  if (!site?.siteId || !pipeline?.planId) return false;
  if (
    state.internalPeer.busy
    || state.internalPeer.materializeBusy
    || state.internalPeer.statusBusy
    || state.internalPeer.applyBusy
    || state.internalPeer.hostRunnerEnsureBusy
    || state.internalPeer.syncBusy
  ) {
    return false;
  }
  if (Date.now() - Number(state.internalPeer.lastStatusAttemptAt || 0) < INTERNAL_PEER_STATUS_AUTO_REFRESH_MS) {
    return false;
  }
  const runtimeStatus = state.internalPeer.runtimeStatus;
  if (!internalPeerRuntimeStatusMatches(runtimeStatus, site, pipeline)) return true;
  return internalPeerRuntimeStatusAgeMs(runtimeStatus) > INTERNAL_PEER_STATUS_AUTO_REFRESH_MS;
}

function scheduleInternalPeerRuntimeStatusRefresh(site, pipeline) {
  if (!shouldAutoRefreshInternalPeerRuntimeStatus(site, pipeline)) return;
  if (internalPeerAutoRefreshTimer) return;
  internalPeerAutoRefreshTimer = setTimeout(() => {
    internalPeerAutoRefreshTimer = null;
    void refreshInternalPeerRuntimeStatus(site, pipeline, { silent: true });
  }, 250);
}

function scheduleInternalPeerRuntimeStatusRefreshFromDashboard(pipelines) {
  const target = preferredInternalPeerStatusTarget(pipelines);
  if (!target) return;
  scheduleInternalPeerRuntimeStatusRefresh(target.site, target.pipeline);
}

function internalPeerRuntimeHealth({ requireFresh = true } = {}) {
  const runtimeStatus = state.internalPeer.runtimeStatus;
  if (!runtimeStatus) return null;
  if (requireFresh && internalPeerRuntimeStatusAgeMs(runtimeStatus) > INTERNAL_PEER_STATUS_AUTO_REFRESH_MS * 4) return null;
  if (runtimeStatus.status === 'passed') return 'passed';
  if (runtimeStatus.status === 'ready') return 'ready';
  if (runtimeStatus.status === 'blocked' || runtimeStatus.status === 'failed') return 'blocked';
  return null;
}

async function refreshInternalPeerRuntimeStatus(site, pipeline, options = {}) {
  if (state.internalPeer.statusBusy) return;
  const silent = options.silent === true;
  state.internalPeer.statusBusy = true;
  state.internalPeer.lastStatusAttemptAt = Date.now();
  if (!silent) {
    state.internalPeer.feedback = { kind: 'info', message: 'Checking Internal service peer status', detail: null };
    if (state.internalPeer.result?.status === 'blocked') {
      state.internalPeer.result = null;
    }
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  }
  try {
    const payload = await requestInternalPeerRuntimeStatus(site, pipeline);
    const runtimeStatus = payload.internalServicePeerRuntimeStatus || null;
    state.internalPeer.runtimeStatus = runtimeStatus;
    if (!silent || runtimeStatus?.status === 'blocked' || internalPeerHostRunnerOffline(runtimeStatus)) {
      state.internalPeer.feedback = {
        kind: runtimeStatus?.status === 'blocked' ? 'warning' : 'success',
        message: internalPeerHostRunnerOffline(runtimeStatus)
          ? 'Native host runner is not reachable; install/start it on the real Internal host, then Install / Restart enables egress-on, installs WG, and assigns 10.88.88.88.'
          : runtimeStatus
            ? `Internal service peer status ${runtimeStatus.status}`
            : 'Internal service peer status checked',
        detail: internalPeerHostRunnerOffline(runtimeStatus)
          ? internalPeerHostRunnerSetupDetail(runtimeStatus)
          : summarizeActionDetail(payload)
      };
    } else if (state.internalPeer.feedback?.kind === 'error' || state.internalPeer.feedback?.kind === 'warning') {
      state.internalPeer.feedback = null;
    }
  } catch (error) {
    if (!silent) {
      state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
    }
  } finally {
    state.internalPeer.statusBusy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    updateTopologyFromPipelines(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

async function ensureInternalPeerHostRunner(site, pipeline) {
  if (state.internalPeer.hostRunnerEnsureBusy) return;
  state.internalPeer.hostRunnerEnsureBusy = true;
  state.internalPeer.feedback = { kind: 'info', message: 'Ensuring Internal host runner through k8s fallback', detail: null };
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson('/internal/v1/admin/actions/execute', {
      method: 'POST',
      body: {
        actionId: 'site-slot.internal-service-peer.host-runner.ensure',
        path: `/internal/v1/config-center/domestic-wg-secrets/${encodeURIComponent(site.siteId)}/internal-service-peer-host-runner`,
        body: {
          siteId: site.siteId,
          planId: pipeline.planId,
          confirmInternalHostRunnerEnsure: true,
          requestedBy: 'desktop-admin',
          requestId: `desktop-internal-host-runner-ensure-${Date.now()}`
        }
      }
    });
    const ensureResult = payload.internalServicePeerHostRunnerEnsure || null;
    state.internalPeer.runtimeStatus = payload.internalServicePeerRuntimeStatus || ensureResult?.afterStatus || state.internalPeer.runtimeStatus;
    state.internalPeer.feedback = {
      kind: ensureResult?.status === 'passed' ? 'success' : ensureResult?.status === 'ready' || ensureResult?.status === 'blocked' ? 'warning' : 'error',
      message: ensureResult ? `Internal host runner ${ensureResult.status}` : 'Internal host runner ensure finished',
      detail: summarizeActionDetail(payload)
    };
  } catch (error) {
    state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
  } finally {
    state.internalPeer.hostRunnerEnsureBusy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

async function installInternalPeerService(site, pipeline) {
  if (state.internalPeer.applyBusy) return;
  if (internalPeerHostRunnerOffline(state.internalPeer.runtimeStatus)) {
    state.internalPeer.feedback = {
      kind: 'warning',
      message: 'Install or start the native host runner on the Internal host before enabling egress-on and installing WG.',
      detail: internalPeerHostRunnerSetupDetail(state.internalPeer.runtimeStatus)
    };
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
    return;
  }
  if (internalPeerInstallUnavailable(state.internalPeer.runtimeStatus)) {
    state.internalPeer.feedback = {
      kind: 'warning',
      message: 'Internal runtime install is not ready.',
      detail: (state.internalPeer.runtimeStatus?.install?.blockedReasons || []).join('\n') || 'Refresh Status after the host runner is reachable.'
    };
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
    return;
  }
  state.internalPeer.applyBusy = true;
  state.internalPeer.feedback = { kind: 'info', message: 'Installing WG service peer and assigning 10.88.88.88 on the Internal host', detail: null };
  renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
  try {
    const payload = await fetchJson('/internal/v1/admin/actions/execute', {
      method: 'POST',
      body: {
        actionId: 'site-slot.internal-service-peer.apply',
        path: `/internal/v1/config-center/domestic-wg-secrets/${encodeURIComponent(site.siteId)}/internal-service-peer-apply`,
        body: {
          siteId: site.siteId,
          planId: pipeline.planId,
          confirmInternalServicePeerApply: true,
          requestedBy: 'desktop-admin',
          requestId: `desktop-internal-service-peer-apply-${Date.now()}`
        }
      }
    });
    const applyResult = payload.internalServicePeerApply || null;
    state.internalPeer.applyResult = applyResult;
    state.internalPeer.runtimeStatus = payload.internalServicePeerRuntimeStatus || applyResult?.afterStatus || null;
    state.internalPeer.feedback = {
      kind: applyResult?.status === 'passed' ? 'success' : ['blocked', 'ready'].includes(applyResult?.status) ? 'warning' : 'error',
      message: applyResult ? `Internal service peer install ${applyResult.status}` : 'Internal service peer install finished',
      detail: summarizeActionDetail(payload)
    };
  } catch (error) {
    state.internalPeer.feedback = { kind: 'error', message: error.message, detail: null };
  } finally {
    state.internalPeer.applyBusy = false;
    renderInternalPeerWorkbench(state.dashboard?.siteSlotPipelines || []);
    renderInspector();
  }
}

function hydratePipelineForWorkbench(pipeline) {
  if (!pipeline || state.currentPipeline?.summary?.planId !== pipeline.planId) return pipeline;
  return {
    ...pipeline,
    ...state.currentPipeline.summary,
    plan: state.currentPipeline.plan
  };
}

function renderDomesticRelayPanel(site, pipeline) {
  if (site.kind !== 'domestic') return '';
  const detailedPipeline = state.currentPipeline?.summary?.planId === pipeline?.planId ? state.currentPipeline : null;
  const plan = detailedPipeline?.plan || pipeline?.plan || {};
  const summary = pipeline || {};
  const nextAction = preferredNextAction(asArray(summary.actionHints));
  const endpoint = domesticEndpointFromPlan(plan, summary);
  const legacy = domesticLegacyCleanupState(plan, summary);
  const productRanges = domesticProductRelayCidrsForSite(site.siteId).join(', ') || '10.90.0.0/16 + registry';
  const profile = inspectorSshProfile('domestic', site.siteId);
  const canCreatePlan = Boolean(profile?.profileId || selectedSshProfileId());
  const status = isFailedOrRollbackPipeline(pipeline) ? 'blocked' : nextAction ? 'ready' : 'planned';
  const statusText = isFailedOrRollbackPipeline(pipeline)
    ? 'history selected'
    : nextAction?.label || 'no pending gate';
  return `
    <section class="domestic-relay-panel" data-status="${escapeHtml(status)}">
      <div class="domestic-relay-head">
        <div>
          <span class="site-kind">Domestic WG Relay 2.0</span>
          <strong>${escapeHtml(statusText)}</strong>
          <p>Internal 统一生成 secret 和 artifact；Domestic 只作为可替换 relay/cache/agent。</p>
        </div>
        <div class="domestic-relay-actions">
          <button class="primary-button" type="button" data-domestic-create-plan ${canCreatePlan ? '' : 'disabled'}>New 2.0 Plan</button>
          <button class="secondary-button" type="button" data-domestic-open-ssh>SSH Access</button>
        </div>
      </div>
      <div class="domestic-relay-grid">
        <span><small>WG endpoint</small><strong>${escapeHtml(endpoint || 'host:51280')}</strong></span>
        <span><small>relay gateway</small><strong>10.88.0.1</strong></span>
        <span><small>Internal service</small><strong>10.88.88.88</strong></span>
        <span><small>standalone users</small><strong>10.89.0.0/16</strong></span>
        <span><small>product ranges</small><strong>${escapeHtml(productRanges)}</strong></span>
        <span data-status="${escapeHtml(legacy.status)}"><small>legacy 1.0</small><strong>${escapeHtml(legacy.label)}</strong></span>
      </div>
    </section>
  `;
}

function launcherServiceVipSetupHintForSummary(summary) {
  const hint = state.launcherServiceVipSetupHint;
  if (!hint || summary?.kind !== 'domestic') return null;
  const siteId = summary.siteId || 'domestic-main';
  return hint.domesticSiteId === siteId ? hint : null;
}

function domesticProductRelayCidrsForSite(siteId) {
  const cidrs = asArray(state.launcherServiceVipSmokes)
    .filter((smoke) => (smoke.domesticSiteId || 'domestic-main') === siteId)
    .flatMap((smoke) => {
      const check = asArray(smoke.checks).find((item) => item.checkId === 'domestic-product-cidrs');
      return String(check?.actual || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
    });
  return [...new Set(cidrs)];
}

function bindDomesticWorkbenchActions(site) {
  if (site.kind !== 'domestic') return;
  const createPlanButton = siteWorkbench.querySelector('[data-domestic-create-plan]');
  if (createPlanButton) {
    createPlanButton.addEventListener('click', () => {
      syncSshProfileFormToSelectedSite(site.siteId, site.kind);
      void createPlanFromSshProfile();
    });
  }
  const openSshButton = siteWorkbench.querySelector('[data-domestic-open-ssh]');
  if (openSshButton) {
    openSshButton.addEventListener('click', () => {
      syncSshProfileFormToSelectedSite(site.siteId, site.kind);
      focusSshProfileForSite(site);
    });
  }
}

function domesticEndpointFromPlan(plan, summary = null) {
  const materializeEndpoint = actionPublicEndpoint(domesticWgMaterializeActionFromSummary(summary));
  if (materializeEndpoint) return materializeEndpoint;
  const host = plan?.host || summary?.host || '';
  const port = plan?.wireGuard?.listenPort || plan?.relay?.listenPort || 51280;
  return host ? `${host}:${port}` : '';
}

function domesticWgMaterializeActionFromSummary(summary = null) {
  return asArray(summary?.actionHints).find((action) => action.actionId === 'site-slot.domestic-wg.materialize') || null;
}

function actionPublicEndpoint(action = null) {
  const endpoint = action?.bodyTemplate?.publicEndpoint;
  return typeof endpoint === 'string' && endpoint.trim() ? endpoint.trim() : '';
}

function domesticLegacyCleanupState(plan, summary = null) {
  const nextActions = asArray(plan?.nextActions?.length ? plan.nextActions : summary?.nextActions);
  if (!asArray(plan?.deploymentPhases).length && nextActions.includes('activate-domestic-peer-center')) {
    return { status: 'ready', label: 'preserve V1 at activate' };
  }
  return { status: 'ready', label: 'manual cleanup only' };
}

/**
 * 新用户第一次拿到 entitlement 时用哪个站点。oversea-main 早期是唯一出海机器，
 * 后来职责变了，所以这个默认必须能在后台改，而不是写死在代码里。
 *
 * 写在 mx-h2i 的 product network 上：Internal 的 defaultUserOverseaSiteId() 以它为准，
 * 并且仍会检查该站点在役（archived / 没有 publicHost 的会被自动跳过）。
 * 只影响「还没有 entitlement 的用户」；已分配的用户不会被这里改动。
 */
function renderOverseaDefaultSitePicker(sites) {
  const current = launcherProductById(MX_H2I_PRODUCT_ID)?.defaultOverseaSiteId || '';
  const selectable = asArray(sites).filter((site) => !site.archived && site.status === 'installed');
  const feedback = state.overseaDefaultSiteFeedback;
  const busy = state.overseaDefaultSiteBusy === true;
  const options = uniqueStringList([...selectable.map((site) => site.siteId), current].filter(Boolean));
  const migrationSources = overseaMigrationSourceSiteIds(selectable);
  const migrationTargets = overseaMigrationTargetSiteIds(selectable);
  return `
    <div class="oversea-default-site">
      <span>
        <strong>Default site</strong>
        <small>新用户首次分配用它；已分配用户不受影响</small>
      </span>
      <select data-oversea-default-site ${busy || !options.length ? 'disabled' : ''}>
        ${options.map((siteId) => `
          <option value="${escapeHtml(siteId)}" ${siteId === current ? 'selected' : ''}>${escapeHtml(siteId)}</option>
        `).join('')}
      </select>
      <button class="secondary-button" type="button" data-oversea-default-site-save ${busy || !options.length ? 'disabled' : ''}>
        ${busy ? 'Saving' : 'Set Default'}
      </button>
      ${feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</span>` : ''}
    </div>
    ${renderOverseaRollout(migrationTargets, current)}
    ${renderOverseaMigration(migrationSources, migrationTargets, current)}
  `;
}

/**
 * Set Default intentionally applies only to new users. This is the explicit,
 * add-only rollout for existing users: Preview freezes the affected user IDs,
 * Apply unions the target into their current assignments, then one site-wide
 * Sync Remote publishes every new account. No source assignment is removed.
 */
function renderOverseaRollout(targetSiteIds, defaultSiteId) {
  const rollout = state.overseaRollout || {};
  const busy = rollout.busy === true || rollout.syncBusy === true;
  const preferredTarget = targetSiteIds.includes(state.selectedSiteId) ? state.selectedSiteId : '';
  const target = targetSiteIds.includes(rollout.toSiteId)
    ? rollout.toSiteId
    : [preferredTarget, defaultSiteId, ...targetSiteIds].find((siteId) => targetSiteIds.includes(siteId)) || '';
  const previewMatches = rollout.preview?.toSiteId === target;
  const result = previewMatches ? rollout.result || null : null;
  const previewUserIds = uniqueStringList(rollout.preview?.userIds);
  const previewComplete = Boolean(result?.matched)
    && previewUserIds.length === Number(result?.matched);
  const option = (siteId) => `<option value="${escapeHtml(siteId)}" ${siteId === target ? 'selected' : ''}>${escapeHtml(siteId)}</option>`;
  return `
    <div class="oversea-default-site oversea-migration oversea-rollout">
      <span>
        <strong>Roll out to existing users</strong>
        <small>低峰操作：只追加目标站，不移除任何旧订阅；Apply 后仅同步一次目标 Oversea</small>
      </span>
      <div class="oversea-migration-controls">
        <select data-oversea-rollout-target ${busy || !targetSiteIds.length ? 'disabled' : ''} aria-label="Rollout target">
          ${targetSiteIds.map(option).join('')}
        </select>
        <button class="secondary-button" type="button" data-oversea-rollout-preview ${busy || !target ? 'disabled' : ''}>
          ${rollout.busy ? 'Working' : 'Preview users'}
        </button>
        <button class="primary-button" type="button" data-oversea-rollout-apply ${busy || !previewComplete || result?.applied ? 'disabled' : ''}>
          Add to users & Sync${result?.matched && !result.applied ? ` (${result.matched})` : ''}
        </button>
        <button class="secondary-button" type="button" data-oversea-rollout-sync ${busy || !target ? 'disabled' : ''}>
          ${rollout.syncBusy ? 'Syncing site' : 'Retry site Sync'}
        </button>
      </div>
      ${rollout.feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(rollout.feedback.kind)}">${escapeHtml(rollout.feedback.message)}</span>` : ''}
      ${result ? `
        <span class="oversea-migration-status" data-kind="${escapeHtml(result.failed ? 'warning' : result.applied ? 'success' : 'info')}">
          ${escapeHtml(result.applied
            ? `${result.changed}/${result.matched} user(s) updated${result.failed ? ` · ${result.failed} failed` : ''}`
            : `${result.matched} active existing user(s) will receive ${target}; existing sites stay assigned`)}
        </span>
      ` : ''}
      ${result?.changes?.length ? `
        <div class="oversea-migration-list">
          ${result.changes.slice(0, 40).map((change) => `
            <article data-status="${escapeHtml(change.status)}">
              <strong>${escapeHtml(change.account || change.userId)}</strong>
              <small>${escapeHtml(asArray(change.before).join(', ') || '-')} → ${escapeHtml(asArray(change.after).join(', ') || '-')}</small>
              <small>${escapeHtml(change.reason || change.status)}</small>
            </article>
          `).join('')}
          ${result.changes.length > 40 ? `<div class="empty-state">… 共 ${escapeHtml(result.changes.length)} 人</div>` : ''}
        </div>
      ` : ''}
    </div>
  `;
}

async function runOverseaRollout(confirm) {
  const rollout = state.overseaRollout || (state.overseaRollout = {});
  if (rollout.busy || rollout.syncBusy) return;
  const toSiteId = String(rollout.toSiteId || '').trim();
  if (!toSiteId) {
    rollout.feedback = { kind: 'error', message: '请选择已完成 Install / Sync 的目标站点' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  const previewMatches = rollout.preview?.toSiteId === toSiteId;
  const previewUserIds = uniqueStringList(rollout.preview?.userIds);
  const previewMatched = Number(rollout.result?.matched || 0);
  if (confirm && (!previewMatches || previewMatched <= 0 || previewUserIds.length !== previewMatched)) {
    rollout.result = null;
    rollout.preview = null;
    rollout.feedback = { kind: 'error', message: 'Preview 已失效或不完整，请重新 Preview' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  if (confirm && !window.confirm(
    `Add ${toSiteId} to ${previewMatched} active existing user(s), then sync that Oversea site once?\n\nAll current site assignments remain unchanged. Domestic / Internal WG is not touched.`
  )) return;
  rollout.busy = true;
  rollout.feedback = null;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  try {
    const payload = await fetchJson('/internal/v1/user-center/oversea-entitlements/rollout', {
      method: 'POST',
      body: {
        toSiteId,
        confirm: confirm === true,
        userIds: confirm ? previewUserIds : undefined,
        requestedBy: 'desktop-admin',
        requestId: `desktop-oversea-rollout-${Date.now()}`
      }
    });
    const result = payload.rollout || null;
    rollout.result = result;
    rollout.preview = result
      ? {
          toSiteId,
          userIds: uniqueStringList(asArray(result.changes)
            .filter((change) => change.status === 'planned')
            .map((change) => change.userId))
        }
      : null;
    rollout.feedback = result
      ? {
          kind: result.failed ? 'error' : result.matched ? 'success' : 'info',
          message: result.applied
            ? `已为 ${result.changed}/${result.matched} 人追加 ${toSiteId}${result.failed ? `，${result.failed} 人失败` : ''}；正在同步目标站`
            : result.matched
              ? `预览：${result.matched} 个现有用户会追加 ${toSiteId}，原有站点全部保留`
              : `所有活跃用户都已分配 ${toSiteId}`
        }
      : { kind: 'error', message: 'Rollout returned no result' };
    if (result?.applied) {
      await refreshUserCenterPanels();
      if (result.changed > 0) await syncOverseaRolloutTarget();
    }
  } catch (error) {
    rollout.feedback = { kind: 'error', message: `批量追加失败：${error.message}` };
  } finally {
    rollout.busy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  }
}

async function syncOverseaRolloutTarget() {
  const rollout = state.overseaRollout || (state.overseaRollout = {});
  const targetSiteId = String(rollout.toSiteId || '').trim();
  if (!targetSiteId || rollout.syncBusy || state.overseaEnsureBusy) return;
  const target = asArray(state.overseaOverview?.sites).find((site) => site.siteId === targetSiteId);
  if (!target || target.archived || target.status !== 'installed') {
    rollout.feedback = { kind: 'error', message: '目标站点必须处于 installed；请先完成 Install / Sync' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  rollout.syncBusy = true;
  rollout.feedback = { kind: 'info', message: `正在同步 ${targetSiteId} 的全部 Internal-issued 账号；不会操作 Domestic / Internal WG` };
  state.selectedSiteId = targetSiteId;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  try {
    await ensureSelectedOversea();
    await refreshUserCenterPanels();
    const terminal = state.overseaTerminalResult;
    rollout.feedback = terminal?.status === 'passed'
      ? { kind: 'success', message: `${targetSiteId} site-wide Sync Remote passed；现有用户将在下次刷新订阅时看到该节点` }
      : { kind: 'error', message: `${targetSiteId} Sync Remote 未通过；用户分配已安全保留，可在低峰点击 Retry site Sync` };
  } catch (error) {
    rollout.feedback = { kind: 'error', message: `目标站同步失败：${error.message}；用户分配未回滚` };
  } finally {
    rollout.syncBusy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  }
}

function overseaMigrationSourceSiteIds(activeSites) {
  // The source is control-plane state, not a live SSH dependency. Entitlements
  // keep a stopped/archived server selectable so users can still be rescued from
  // it after the machine has already disappeared.
  return uniqueStringList([
    ...asArray(state.userCenter.overseaEntitlements).flatMap((entitlement) => asArray(entitlement.siteIds)),
    ...asArray(activeSites).map((site) => site.siteId)
  ]);
}

function overseaMigrationTargetSiteIds(activeSites) {
  // A target, unlike a source, must already have a passing remote install.
  return uniqueStringList(asArray(activeSites)
    .filter((site) => !site.archived && site.status === 'installed')
    .map((site) => site.siteId));
}

/**
 * 存量用户不会因为改了 Default site 就自动搬家——那只管新用户。
 * 站点退役/改用途时需要这个批量迁移：先 Preview 看清楚会动谁，再 Apply。
 */
function overseaMigrationTargetSyncSummary(fromSiteId, toSiteId) {
  const matched = asArray(state.userCenter.overseaEntitlements)
    .filter((entitlement) => asArray(entitlement.siteIds).includes(fromSiteId));
  const synced = matched.filter((entitlement) => asArray(entitlement.accounts).some((account) => (
    account.siteId === toSiteId
    && account.status === 'active'
    && account.runtimeSync?.status === 'synced'
  ))).length;
  return { total: matched.length, synced, ready: matched.length > 0 && synced === matched.length };
}

function overseaMigrationSourceUserIds(fromSiteId) {
  return uniqueStringList(asArray(state.userCenter.overseaEntitlements)
    .filter((entitlement) => asArray(entitlement.siteIds).includes(fromSiteId))
    .map((entitlement) => entitlement.userId)).sort();
}

function overseaMigrationTargetSyncProofValid(migration, fromSiteId, toSiteId, sourceUserIds, now = Date.now()) {
  const proof = migration?.targetSyncProof;
  const proofUserIds = uniqueStringList(proof?.userIds).sort();
  const expectedUserIds = uniqueStringList(sourceUserIds).sort();
  return Boolean(
    proof?.status === 'passed'
    && proof.fromSiteId === fromSiteId
    && proof.toSiteId === toSiteId
    && Number.isFinite(proof.passedAt)
    && now - proof.passedAt <= 15 * 60 * 1000
    && proofUserIds.length === expectedUserIds.length
    && proofUserIds.every((userId, index) => userId === expectedUserIds[index])
  );
}

function renderOverseaMigration(sourceSiteIds, targetSiteIds, defaultSiteId) {
  const migration = state.overseaMigration || {};
  const busy = migration.busy === true || migration.syncBusy === true;
  const mode = migration.mode === 'replace' ? 'replace' : 'add';
  const preferredTarget = targetSiteIds.includes(state.selectedSiteId) ? state.selectedSiteId : '';
  const from = sourceSiteIds.includes(migration.fromSiteId)
    ? migration.fromSiteId
    : sourceSiteIds.includes(defaultSiteId) && defaultSiteId !== preferredTarget
      ? defaultSiteId
      : sourceSiteIds.find((siteId) => siteId !== preferredTarget) || sourceSiteIds[0] || '';
  const to = targetSiteIds.includes(migration.toSiteId)
    ? migration.toSiteId
    : [preferredTarget, defaultSiteId, ...targetSiteIds].find((siteId) => targetSiteIds.includes(siteId) && siteId !== from) || '';
  const previewMatches = migration.preview?.mode === mode
    && migration.preview?.fromSiteId === from
    && migration.preview?.toSiteId === to;
  const result = previewMatches ? migration.result || null : null;
  const previewUserIds = uniqueStringList(migration.preview?.userIds);
  const previewComplete = Boolean(result?.matched)
    && previewUserIds.length === Number(result?.matched);
  const targetSync = overseaMigrationTargetSyncSummary(from, to);
  const sourceUserIds = overseaMigrationSourceUserIds(from);
  const freshTargetSync = overseaMigrationTargetSyncProofValid(migration, from, to, sourceUserIds);
  const pairInvalid = !from || !to || from === to;
  const cutoverBlocked = mode === 'replace' && (!targetSync.ready || !freshTargetSync);
  const option = (siteId, selected) => `<option value="${escapeHtml(siteId)}" ${siteId === selected ? 'selected' : ''}>${escapeHtml(siteId)}</option>`;
  return `
    <div class="oversea-default-site oversea-migration">
      <span>
        <strong>Migrate subscriptions</strong>
        <small>源站可以已停机；先 Add Target，再只同步目标；全部 synced 后才 Cut Over</small>
      </span>
      <div class="oversea-migration-controls">
        <select data-oversea-migrate-mode ${busy ? 'disabled' : ''} aria-label="Migration phase">
          <option value="add" ${mode === 'add' ? 'selected' : ''}>1 · Add Target (keep source)</option>
          <option value="replace" ${mode === 'replace' ? 'selected' : ''}>2 · Cut Over (remove source)</option>
        </select>
        <select data-oversea-migrate-from ${busy ? 'disabled' : ''} aria-label="Migration source">
          ${sourceSiteIds.map((siteId) => option(siteId, from)).join('')}
        </select>
        <span class="oversea-migration-arrow" aria-hidden="true">→</span>
        <select data-oversea-migrate-to ${busy ? 'disabled' : ''} aria-label="Migration target">
          ${targetSiteIds.map((siteId) => option(siteId, to)).join('')}
        </select>
        <button class="secondary-button" type="button" data-oversea-migrate-preview ${busy || pairInvalid ? 'disabled' : ''}>
          ${migration.busy ? 'Working' : 'Preview'}
        </button>
        <button class="secondary-button" type="button" data-oversea-migrate-apply ${busy || pairInvalid || cutoverBlocked || !previewComplete || result?.applied ? 'disabled' : ''}>
          ${mode === 'add' ? 'Add Target' : 'Cut Over'}${result?.matched && !result.applied ? ` (${result.matched})` : ''}
        </button>
        <button class="secondary-button" type="button" data-oversea-migrate-sync-target ${busy || !to ? 'disabled' : ''}>
          ${migration.syncBusy ? 'Syncing Target' : 'Sync Target'}
        </button>
      </div>
      <span class="oversea-migration-status" data-kind="${escapeHtml(targetSync.ready ? 'success' : 'warning')}">
        Target runtime: ${escapeHtml(`${targetSync.synced}/${targetSync.total} source user(s) synced`)} · ${freshTargetSync ? 'fresh Sync Target passed' : 'fresh Sync Target required'}${cutoverBlocked ? ' · Cut Over locked' : ''}
      </span>
      ${migration.feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(migration.feedback.kind)}">${escapeHtml(migration.feedback.message)}</span>` : ''}
      ${result?.changes?.length ? `
        <div class="oversea-migration-list">
          ${result.changes.slice(0, 40).map((change) => `
            <article data-status="${escapeHtml(change.status)}">
              <strong>${escapeHtml(change.account || change.userId)}</strong>
              <small>${escapeHtml(asArray(change.before).join(', ') || '-')} → ${escapeHtml(asArray(change.after).join(', ') || '-')}</small>
              <small>${escapeHtml(change.reason || change.status)}</small>
            </article>
          `).join('')}
          ${result.changes.length > 40 ? `<div class="empty-state">… 共 ${escapeHtml(result.changes.length)} 人</div>` : ''}
        </div>
      ` : ''}
    </div>
  `;
}

async function runOverseaMigration(confirm) {
  const migration = state.overseaMigration || (state.overseaMigration = {});
  if (migration.busy) return;
  const fromSiteId = migration.fromSiteId;
  const toSiteId = migration.toSiteId;
  const mode = migration.mode === 'replace' ? 'replace' : 'add';
  if (!fromSiteId || !toSiteId || fromSiteId === toSiteId) {
    migration.feedback = { kind: 'error', message: '请选择两个不同的站点' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  const previewMatches = migration.preview?.mode === mode
    && migration.preview?.fromSiteId === fromSiteId
    && migration.preview?.toSiteId === toSiteId;
  const previewUserIds = uniqueStringList(migration.preview?.userIds);
  const previewMatched = Number(migration.result?.matched || 0);
  if (confirm && (!previewMatches || previewMatched <= 0 || previewUserIds.length !== previewMatched)) {
    migration.result = null;
    migration.preview = null;
    migration.feedback = { kind: 'error', message: 'Preview 已失效或不完整，请重新 Preview 后再执行' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  const targetSync = overseaMigrationTargetSyncSummary(fromSiteId, toSiteId);
  const sourceUserIds = overseaMigrationSourceUserIds(fromSiteId);
  const freshTargetSync = overseaMigrationTargetSyncProofValid(migration, fromSiteId, toSiteId, sourceUserIds);
  if (confirm && mode === 'replace' && (!targetSync.ready || !freshTargetSync)) {
    migration.feedback = {
      kind: 'error',
      message: `Cut Over 已锁定：${toSiteId} 需本页 fresh Sync Target passed，且当前为 ${targetSync.synced}/${targetSync.total} 个源站用户 synced`
    };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  if (confirm && !window.confirm(mode === 'add'
    ? `Add ${toSiteId} to ${migration.result?.matched || 0} user(s)?\n\n${fromSiteId} remains assigned. Then sync the target from this page before Cut Over.`
    : `Cut over ${migration.result?.matched || 0} user(s) from ${fromSiteId} to ${toSiteId}?\n\nThe source is removed from their next subscription refresh.`
  )) return;
  migration.busy = true;
  migration.feedback = null;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  try {
    const payload = await fetchJson('/internal/v1/user-center/oversea-entitlements/migrate', {
      method: 'POST',
      body: {
        fromSiteId,
        toSiteId,
        mode,
        confirm: confirm === true,
        userIds: confirm ? previewUserIds : undefined,
        requestedBy: 'desktop-admin',
        requestId: `desktop-oversea-migrate-${Date.now()}`
      }
    });
    const result = payload.migration || null;
    migration.result = result;
    migration.preview = result
      ? {
          mode,
          fromSiteId,
          toSiteId,
          userIds: uniqueStringList(asArray(result.changes).map((change) => change.userId))
        }
      : null;
    if (result?.applied && mode === 'add') migration.targetSyncProof = null;
    migration.feedback = result
      ? {
          kind: result.failed ? 'error' : result.matched ? 'success' : 'info',
          message: result.applied
            ? mode === 'add'
              ? `已为 ${result.changed}/${result.matched} 人追加 ${toSiteId}${result.failed ? `，${result.failed} 人失败` : ''}；源站保留，请点 Sync Target`
              : `已切换 ${result.changed}/${result.matched} 人到 ${toSiteId}${result.failed ? `，${result.failed} 人失败` : ''}；确认订阅后再 Archive 源站`
            : result.matched
              ? mode === 'add'
                ? `预览：${result.matched} 人会追加 ${toSiteId}，${fromSiteId} 保留`
                : `预览：${result.matched} 人会移除 ${fromSiteId} 并保留 ${toSiteId}`
              : `没有用户还在 ${fromSiteId}`
        }
      : { kind: 'error', message: 'Migration returned no result' };
    if (result?.applied) await refreshUserCenterPanels();
  } catch (error) {
    migration.feedback = { kind: 'error', message: `迁移失败：${error.message}` };
  } finally {
    migration.busy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  }
}

async function syncOverseaMigrationTarget() {
  const migration = state.overseaMigration || (state.overseaMigration = {});
  const targetSiteId = migration.toSiteId;
  if (!targetSiteId || migration.syncBusy || state.overseaEnsureBusy) return;
  const target = asArray(state.overseaOverview?.sites).find((site) => site.siteId === targetSiteId);
  if (!target || target.archived || target.status !== 'installed') {
    migration.feedback = { kind: 'error', message: '目标站点必须先完成 Install / Sync' };
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
    return;
  }
  migration.syncBusy = true;
  migration.feedback = { kind: 'info', message: `正在从页面同步 ${targetSiteId}，不会操作 Domestic / Internal WG` };
  state.selectedSiteId = targetSiteId;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  try {
    await ensureSelectedOversea();
    await refreshUserCenterPanels();
    const result = state.overseaTerminalResult;
    if (result?.status === 'passed') {
      migration.targetSyncProof = {
        status: 'passed',
        fromSiteId: migration.fromSiteId,
        toSiteId: targetSiteId,
        userIds: overseaMigrationSourceUserIds(migration.fromSiteId),
        passedAt: Date.now()
      };
      migration.feedback = { kind: 'success', message: `${targetSiteId} fresh Sync Target passed；请检查 Target runtime 计数后再 Cut Over` };
    } else {
      migration.targetSyncProof = null;
      migration.feedback = { kind: 'error', message: `${targetSiteId} Sync Remote 未通过：${result?.stderr || result?.status || 'unknown'}` };
    }
  } catch (error) {
    migration.targetSyncProof = null;
    migration.feedback = { kind: 'error', message: `Sync Target 失败：${error.message}` };
  } finally {
    migration.syncBusy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  }
}

async function saveOverseaDefaultSite(siteId) {
  const desired = String(siteId || '').trim();
  if (!desired || state.overseaDefaultSiteBusy) return;
  state.overseaDefaultSiteBusy = true;
  state.overseaDefaultSiteFeedback = null;
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(MX_H2I_PRODUCT_ID)}`, {
      method: 'POST',
      body: {
        defaultOverseaSiteId: desired,
        requestedBy: 'desktop-admin',
        requestId: `desktop-oversea-default-${Date.now()}`
      }
    });
    if (payload.product) upsertLocalLauncherProduct(payload.product);
    state.overseaDefaultSiteFeedback = {
      kind: 'success',
      message: `新用户默认站点已设为 ${payload.product?.defaultOverseaSiteId || desired}`
    };
  } catch (error) {
    state.overseaDefaultSiteFeedback = { kind: 'error', message: `设置默认站点失败：${error.message}` };
  } finally {
    state.overseaDefaultSiteBusy = false;
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines);
  }
}

function renderOverseaWorkbench(pipelines) {
  const overview = state.overseaOverview;
  const overviewSites = asArray(overview?.sites);
  const allSites = overseaSitesWithDraft(overviewSites);
  const archivedCount = allSites.filter((site) => site.archived || site.status === 'archived').length;
  const sites = state.overseaShowArchived
    ? allSites
    : allSites.filter((site) => !site.archived && site.status !== 'archived');
  deploymentSiteCount.textContent = overview ? `${sites.length} active${archivedCount ? ` · ${archivedCount} archived` : ''}` : '0 nodes';
  if (state.overseaOverviewError) {
    siteWorkbench.innerHTML = `<div class="empty-state">Oversea overview unavailable: ${escapeHtml(state.overseaOverviewError)}</div>`;
    renderInspector();
    return;
  }
  if (!overview) {
    siteWorkbench.innerHTML = '<div class="empty-state">Loading Oversea overview</div>';
    renderInspector({ mode: 'loading' });
    return;
  }
  if (!state.selectedSiteId && sites[0]) state.selectedSiteId = sites[0].siteId;
  const selected = sites.find((site) => site.siteId === state.selectedSiteId) || sites[0] || null;
  if (selected) {
    state.selectedSiteId = selected.siteId;
    syncSshProfileFormToSelectedSite(selected.siteId, 'oversea');
  }
  const counts = overview.counts || {};
  const mihomo = overview.mihomo || {};
  const feedback = state.overseaEnsureFeedback
    ? `<div class="profile-feedback oversea-feedback" data-kind="${escapeHtml(state.overseaEnsureFeedback.kind)}">${escapeHtml(state.overseaEnsureFeedback.message)}</div>`
    : '';
  siteWorkbench.innerHTML = `
    <section class="oversea-summary-grid">
      <article>
        <span>Oversea Nodes</span>
        <strong>${escapeHtml(sites.length)}</strong>
        <small>${escapeHtml(counts.installed || 0)} installed / ${escapeHtml(counts.readyToInstall || 0)} ready${archivedCount ? ` / ${escapeHtml(archivedCount)} archived` : ''}</small>
      </article>
      <article>
        <span>Internal mihomo</span>
        <strong>${escapeHtml(mihomo.status || 'not-configured')}</strong>
        <small>${escapeHtml(mihomo.routingPolicy || 'cn-direct')} / ${escapeHtml(mihomo.subscriptions || 0)} hysteria2 subscriptions</small>
      </article>
      <article>
        <span>H Delivery</span>
        <strong>按站点验证</strong>
        <small>安装、用户同步与终端连通分别验收</small>
      </article>
    </section>
    ${feedback}
    <section class="oversea-console">
      <div class="oversea-node-list">
        <div class="oversea-list-toolbar">
          <span>
            <strong>Site Registry</strong>
            <small>${state.siteDraft?.kind === 'oversea' ? 'draft pending save' : state.overseaShowArchived ? 'active + archived evidence' : 'active profiles; archived evidence hidden'}</small>
          </span>
          ${archivedCount ? `<button class="secondary-button" type="button" data-oversea-toggle-archived>${state.overseaShowArchived ? 'Hide Archived' : `Show Archived (${escapeHtml(archivedCount)})`}</button>` : ''}
          <button class="secondary-button" type="button" data-oversea-new>New Oversea</button>
        </div>
        ${renderOverseaDefaultSitePicker(sites)}
        ${sites.length ? sites.map((site) => `
          <button class="oversea-node-card ${site.siteId === state.selectedSiteId ? 'is-selected' : ''}" type="button" data-oversea-site="${escapeHtml(site.siteId)}">
            <span>
              <strong>${escapeHtml(site.siteId)}</strong>
              <small>${escapeHtml(site.host || 'host pending')}</small>
            </span>
            <span class="health-chip" data-health="${escapeHtml(normalizeStageStatus(site.status))}">${escapeHtml(site.status || 'planned')}</span>
          </button>
        `).join('') : `<div class="empty-state">${archivedCount ? 'No active Oversea nodes. Archived evidence is preserved and hidden.' : 'No Oversea nodes yet. Click New Oversea to start.'}</div>`}
      </div>
      <section class="oversea-detail">
        ${selected ? renderOverseaSiteDetail(selected) : '<div class="empty-state">Select an Oversea node</div>'}
      </section>
    </section>
  `;
  renderInspector();
  const newButton = siteWorkbench.querySelector('[data-oversea-new]');
  if (newButton) {
    newButton.addEventListener('click', () => {
      startNewSiteProfile('oversea');
    });
  }
  const archivedToggle = siteWorkbench.querySelector('[data-oversea-toggle-archived]');
  if (archivedToggle) {
    archivedToggle.addEventListener('click', () => {
      state.overseaShowArchived = !state.overseaShowArchived;
      renderDeploymentWorkbench(pipelines);
    });
  }
  for (const button of siteWorkbench.querySelectorAll('[data-oversea-site]')) {
    button.addEventListener('click', () => {
      state.selectedSiteId = button.dataset.overseaSite || null;
      state.overseaEnsureFeedback = null;
      state.overseaRecovery = null;
      state.overseaTerminalCommand = '';
      state.overseaTerminalResult = null;
      renderDeploymentWorkbench(pipelines);
      renderInspector();
      const active = activePipelineForSite(pipelines, 'oversea', state.selectedSiteId);
      if (active?.planId) {
        void refreshPipelineDetail(active.planId);
      } else {
        state.selectedPlanId = null;
        state.currentPipeline = null;
        renderEmptyPipeline();
      }
    });
  }
  const defaultSiteSave = siteWorkbench.querySelector('[data-oversea-default-site-save]');
  if (defaultSiteSave) {
    defaultSiteSave.addEventListener('click', () => {
      const picker = siteWorkbench.querySelector('[data-oversea-default-site]');
      void saveOverseaDefaultSite(picker?.value);
    });
  }
  const rolloutTarget = siteWorkbench.querySelector('[data-oversea-rollout-target]');
  if (rolloutTarget) {
    state.overseaRollout = state.overseaRollout || {};
    const normalizedTarget = rolloutTarget.value || '';
    if (state.overseaRollout.toSiteId !== normalizedTarget) {
      state.overseaRollout.toSiteId = normalizedTarget;
      state.overseaRollout.result = null;
      state.overseaRollout.preview = null;
      state.overseaRollout.feedback = null;
    }
    rolloutTarget.addEventListener('change', () => {
      state.overseaRollout = {
        ...state.overseaRollout,
        toSiteId: rolloutTarget.value,
        result: null,
        preview: null,
        feedback: null
      };
      renderDeploymentWorkbench(pipelines);
    });
  }
  const rolloutPreview = siteWorkbench.querySelector('[data-oversea-rollout-preview]');
  if (rolloutPreview) rolloutPreview.addEventListener('click', () => void runOverseaRollout(false));
  const rolloutApply = siteWorkbench.querySelector('[data-oversea-rollout-apply]');
  if (rolloutApply) rolloutApply.addEventListener('click', () => void runOverseaRollout(true));
  const rolloutSync = siteWorkbench.querySelector('[data-oversea-rollout-sync]');
  if (rolloutSync) rolloutSync.addEventListener('click', () => void syncOverseaRolloutTarget());
  const migrateFrom = siteWorkbench.querySelector('[data-oversea-migrate-from]');
  const migrateTo = siteWorkbench.querySelector('[data-oversea-migrate-to]');
  const migrateMode = siteWorkbench.querySelector('[data-oversea-migrate-mode]');
  for (const [picker, field] of [[migrateMode, 'mode'], [migrateFrom, 'fromSiteId'], [migrateTo, 'toSiteId']]) {
    if (!picker) continue;
    state.overseaMigration = state.overseaMigration || {};
    const normalizedValue = picker.value || '';
    if (state.overseaMigration[field] !== normalizedValue) {
      // A site may disappear or become non-targetable after refresh. Persist the
      // fallback actually shown in the picker and invalidate the old preview.
      state.overseaMigration[field] = normalizedValue;
      state.overseaMigration.result = null;
      state.overseaMigration.preview = null;
      state.overseaMigration.feedback = null;
      if (field !== 'mode') state.overseaMigration.targetSyncProof = null;
    }
    picker.addEventListener('change', () => {
      // A changed pair invalidates the preview: never let Apply act on stale counts.
      state.overseaMigration = {
        ...state.overseaMigration,
        [field]: picker.value,
        result: null,
        preview: null,
        feedback: null,
        ...(field === 'mode' ? {} : { targetSyncProof: null })
      };
      renderDeploymentWorkbench(pipelines);
    });
  }
  const migratePreview = siteWorkbench.querySelector('[data-oversea-migrate-preview]');
  if (migratePreview) migratePreview.addEventListener('click', () => void runOverseaMigration(false));
  const migrateApply = siteWorkbench.querySelector('[data-oversea-migrate-apply]');
  if (migrateApply) migrateApply.addEventListener('click', () => void runOverseaMigration(true));
  const migrateSyncTarget = siteWorkbench.querySelector('[data-oversea-migrate-sync-target]');
  if (migrateSyncTarget) migrateSyncTarget.addEventListener('click', () => void syncOverseaMigrationTarget());
  const ensureButton = siteWorkbench.querySelector('[data-oversea-ensure]');
  if (ensureButton) {
    ensureButton.addEventListener('click', () => {
      void ensureSelectedOversea();
    });
  }
  const recoverButton = siteWorkbench.querySelector('[data-oversea-recover]');
  if (recoverButton) recoverButton.addEventListener('click', () => void recoverSelectedOversea(true));
  const recoveryCheckButton = siteWorkbench.querySelector('[data-oversea-recovery-check]');
  if (recoveryCheckButton) recoveryCheckButton.addEventListener('click', () => void recoverSelectedOversea(false));
  const refreshButton = siteWorkbench.querySelector('[data-oversea-refresh]');
  if (refreshButton) {
    refreshButton.addEventListener('click', () => {
      void refreshAdmin();
    });
  }
  const archiveButton = siteWorkbench.querySelector('[data-oversea-archive]');
  if (archiveButton) {
    archiveButton.addEventListener('click', () => {
      void setSelectedOverseaArchived(archiveButton.dataset.overseaArchive === 'archive');
    });
  }
  const editProfileButton = siteWorkbench.querySelector('[data-oversea-edit-profile]');
  if (editProfileButton) {
    editProfileButton.addEventListener('click', () => {
      const site = selectedOverseaSite();
      if (site) focusSshProfileForSite(site);
    });
  }
  const reuseHostSshButton = siteWorkbench.querySelector('[data-oversea-reuse-host-ssh]');
  if (reuseHostSshButton) {
    reuseHostSshButton.addEventListener('click', () => {
      const site = selectedOverseaSite();
      if (site) copyHostSshCredentialToSite(site);
    });
  }
  const terminalInput = siteWorkbench.querySelector('[data-oversea-terminal-input]');
  if (terminalInput) {
    terminalInput.addEventListener('input', () => {
      state.overseaTerminalCommand = terminalInput.value;
    });
  }
  for (const button of siteWorkbench.querySelectorAll('[data-oversea-terminal-template]')) {
    button.addEventListener('click', () => {
      const template = overseaTerminalTemplates[button.dataset.overseaTerminalTemplate] || overseaTerminalTemplates.inspect;
      state.overseaTerminalCommand = template;
      state.overseaTerminalResult = null;
      renderDeploymentWorkbench(pipelines);
      renderInspector();
    });
  }
  const terminalRunButton = siteWorkbench.querySelector('[data-oversea-terminal-run]');
  if (terminalRunButton) {
    terminalRunButton.addEventListener('click', () => {
      void runSelectedOverseaTerminal();
    });
  }
}

function isOverseaDeliveryUnverified(reachability) {
  // Compatibility with servers returning the static Internal-only plan.
  return reachability?.verdict === 'h-endpoint-blocked'
    && reachability.currentBoundary === 'internal-only';
}

function renderOverseaSiteDetail(site) {
  const status = site.status || 'planned';
  const installed = status === 'installed';
  const archived = site.archived || status === 'archived';
  const installDisabled = state.overseaEnsureBusy || state.overseaRecoveryBusy || archived || status === 'blocked' || status === 'draft' || status === 'needs-ssh-profile' || !site.sshProfile?.profileId;
  const installLabel = state.overseaEnsureBusy
    ? 'Running'
    : archived
      ? 'Unarchive First'
      : status === 'blocked'
        ? 'Blocked'
        : status === 'draft' || !site.sshProfile?.profileId
          ? 'Save Profile First'
          : installed
            ? 'Sync Remote'
            : 'Install / Sync';
  const deliveryUnverified = isOverseaDeliveryUnverified(site.reachability);
  const services = asArray(site.services).map((service) => service.name === 'H Delivery' && deliveryUnverified
    ? { ...service, status: 'pending-evidence', detail: 'WG / H2I / DNS 待验证' }
    : service);
  const subscriptions = asArray(site.subscriptions);
  const failure = site.runtime?.failure || null;
  const hostPeer = sameHostPeerProfile(site);
  return `
    <div class="oversea-detail-head">
      <div>
        <span class="site-kind">Oversea</span>
        <h4>${escapeHtml(site.siteId)}</h4>
        <p>${escapeHtml(site.host || 'Host not configured')}</p>
      </div>
      <div class="oversea-actions">
        ${hostPeer ? '<button class="secondary-button" type="button" data-oversea-reuse-host-ssh>Reuse Host SSH</button>' : ''}
        <button class="secondary-button" type="button" data-oversea-edit-profile>Edit Profile</button>
        <button class="secondary-button" type="button" data-oversea-archive="${site.archived ? 'unarchive' : 'archive'}" ${state.overseaRecoveryBusy || state.overseaArchiveBusy ? 'disabled' : ''} title="${site.archived ? 'Restore this Oversea node and re-activate its access accounts' : 'Retire this Oversea node: pauses its access accounts so it drops out of every user subscription. Evidence is preserved and it can be restored.'}">${site.archived ? 'Unarchive' : 'Archive'}</button>
        <button class="primary-button" type="button" data-oversea-ensure ${installDisabled ? 'disabled' : ''}>
          ${escapeHtml(installLabel)}
        </button>
        <button class="secondary-button" type="button" data-oversea-refresh>Refresh</button>
      </div>
    </div>
    ${renderOverseaRecovery(site)}
    <div class="oversea-service-grid">
      ${services.map((service) => `
        <article data-status="${escapeHtml(normalizeStageStatus(service.status))}">
          <span>${escapeHtml(service.name)}</span>
          <strong>${escapeHtml(service.name === 'H Delivery' && service.status === 'pending-evidence' ? '待验证' : service.status || 'unknown')}</strong>
          <small>${escapeHtml(service.detail || '-')}</small>
        </article>
      `).join('')}
    </div>
    ${deliveryUnverified ? `
      <section class="oversea-boundary-note" aria-label="H Delivery 验证条件">
        <strong>H Delivery：终端链路待验证</strong>
        <p>internal-only 是订阅发布边界；当前计划未接入终端实测结果，不能据此判断网络故障，也不阻止 Oversea 安装或用户同步。</p>
        <ul>
          <li>Domestic WG：需验证终端握手和到 Internal 的内部路由。</li>
          <li>H2I：需验证经 Domestic 访问 Internal 的代理链路。</li>
          <li>Internal DNS：需验证经中继解析内部域名。</li>
        </ul>
        <p>最终需由终端成功拉取订阅并连接此 Oversea。已有 MX-H2I 正常联网时，不要为此提示重建或重启 WG。</p>
      </section>
    ` : ''}
    <dl class="oversea-runtime-meta">
      <div><dt>SSH profile</dt><dd>${escapeHtml(site.sshProfile?.profileId || 'not linked')}</dd></div>
      <div><dt>HY2 UDP</dt><dd>${escapeHtml(site.runtime?.serverPorts || site.sshProfile?.serverPorts || site.mihomoSite?.serverPorts || '51288')}</dd></div>
      <div><dt>Health TCP</dt><dd>${escapeHtml(site.runtime?.exportPort || site.sshProfile?.exportPort || '3434')}</dd></div>
      <div><dt>Callback</dt><dd>${escapeHtml(site.runtime?.callbackMode || (site.runtime?.overseaCallbackBaseUrl || site.sshProfile?.overseaCallbackBaseUrl ? 'remote-callback' : 'push-only'))}</dd></div>
      <div><dt>Worker URL</dt><dd>${escapeHtml(workerInternalBaseUrlForSite(site))}</dd></div>
      <div><dt>Identity</dt><dd>${escapeHtml(site.sshProfile?.identityFile || '-')}</dd></div>
      <div><dt>SSH Config</dt><dd>${escapeHtml(site.sshProfile?.sshConfigFile || '-')}</dd></div>
      <div><dt>Worker report</dt><dd>${escapeHtml(site.runtime?.workerReportStatus || '-')} ${escapeHtml(site.runtime?.workerReportId || '')}</dd></div>
      <div><dt>Evidence</dt><dd>${escapeHtml(asArray(site.runtime?.evidenceMode).join(' / ') || '-')}</dd></div>
    </dl>
    ${renderSameHostNote(site, hostPeer)}
    ${failure ? `
      <div class="oversea-failure-summary">
        <strong>${escapeHtml(failure.phase || failure.stepId || 'failed step')}</strong>
        <span>${escapeHtml(failure.message || 'worker step failed')}</span>
      </div>
    ` : ''}
    ${renderOverseaTerminal(site)}
    <section class="subscription-panel">
      <div class="section-title compact-title">
        <h4>Internal mihomo -> hysteria2 subscriptions</h4>
        <span>${subscriptions.length}</span>
      </div>
      ${subscriptions.length ? `
        <div class="subscription-table">
          ${subscriptions.map((subscription) => `
            <div class="subscription-row">
              <strong>${escapeHtml(subscription.username)}</strong>
              <span>${escapeHtml(subscription.role)}</span>
              <code>${escapeHtml(subscription.subscriptionUrl || subscription.subscriptionPath || '-')}</code>
              <span>${escapeHtml(subscription.deliveryStatus || subscription.status || '-')}</span>
            </div>
          `).join('')}
        </div>
      ` : '<div class="empty-state">No subscriptions issued yet. Install / Sync will issue Internal and Domestic bootstrap accounts plus Internal01-09.</div>'}
    </section>
    ${deliveryUnverified ? '' : `<div class="oversea-boundary-note">
      ${escapeHtml(site.reachability?.verdict || 'internal-output-pending')} / ${escapeHtml(site.reachability?.currentBoundary || 'unknown')} / 终端订阅交付状态与 Oversea 安装状态分别验收。
    </div>`}
  `;
}

function renderSameHostNote(site, hostPeer) {
  if (!hostPeer) return '';
  return `
    <div class="same-host-note">
      <strong>Same physical host as ${escapeHtml(hostPeer.siteId)}</strong>
      <span>Software probes hit ${escapeHtml(site.host || hostPeer.host || '-')}; Internal mihomo still publishes site-scoped hysteria2 subscriptions and evidence for ${escapeHtml(site.siteId)}.</span>
    </div>
  `;
}

function renderOverseaRecovery(site) {
  const host = site.sshProfile?.host || site.host;
  const busy = state.overseaRecoveryBusy || state.overseaEnsureBusy || state.overseaTerminalBusy || state.overseaArchiveBusy;
  const disabled = busy || !site.sshProfile?.profileId || !host || site.archived || site.status === 'archived' || site.status === 'draft';
  const recovery = state.overseaRecovery?.siteId === site.siteId && state.overseaRecovery?.host === host ? state.overseaRecovery : null;
  const result = recovery?.result;
  const details = result ? [
    `status: ${result.status} / changed: ${result.changed === true ? 'yes' : 'no'}`,
    ...(result.reportId ? [`report: ${result.reportId}`] : []),
    ...asArray(result.steps).map((step) => `${step.stepId}: ${step.status}${step.message ? ` / ${step.message}` : ''}`),
    ...asArray(result.blockedReasons),
    ...asArray(result.warnings).map((warning) => `warning: ${warning}`),
    ...asArray(result.nextActions).map((action) => `next: ${action}`)
  ].join('\n') : '';
  return `
    <section class="oversea-boundary-note" aria-label="Oversea 节点恢复">
      <strong>节点检查与恢复</strong>
      <p>已保存目标：${escapeHtml(site.siteId)} / ${escapeHtml(host || 'Host not configured')}。更换 IP 请先通过 Edit Profile 保存。服务恢复需要 SSH 已能连接；同 IP 换机出现 SSH 错误时，继续使用原有 Refresh Host Key / Bootstrap Key。此操作不会自动接受新主机指纹。</p>
      <div class="oversea-actions">
        <button class="secondary-button" type="button" data-oversea-recovery-check ${disabled ? 'disabled' : ''}>只读检查</button>
        <button class="secondary-button" type="button" data-oversea-recover ${disabled ? 'disabled' : ''}>${state.overseaRecoveryBusy ? '检查中' : '检查并恢复'}</button>
      </div>
      ${recovery?.feedback ? `<p class="profile-feedback" data-kind="${escapeHtml(recovery.feedback.kind)}">${escapeHtml(recovery.feedback.message)}</p>` : ''}
      ${details ? `<pre class="terminal-screen">${escapeHtml(details)}</pre>` : ''}
      ${result?.status === 'blocked' || result?.status === 'failed' ? '<p>若 SSH 主机指纹变化，请使用 SSH Access 的 Refresh Host Key；若认证失败，请用 Bootstrap Key 重新安装已有公钥，Rotate 保持不勾选。目标 IP 不匹配时，刷新 Profile 后重试。</p>' : ''}
    </section>
  `;
}

function renderOverseaTerminal(site) {
  const command = state.overseaTerminalCommand || overseaTerminalTemplates.inspect;
  const terminal = state.overseaTerminalResult;
  const status = terminal?.status || 'idle';
  const terminalHint = terminalActionHint(terminal);
  const output = terminal ? [
    `status: ${terminal.status || 'unknown'}${terminal.exitCode !== undefined && terminal.exitCode !== null ? ` / exit ${terminal.exitCode}` : ''}`,
    `site: ${site.siteId}`,
    terminal.diagnosis ? `diagnosis: ${terminal.diagnosis.category || 'unknown'} / ${terminal.diagnosis.summary || '-'}` : '',
    terminal.diagnosis?.tcpProbe ? `tcp: ${terminal.diagnosis.tcpProbe.status || 'unknown'} / ${terminal.diagnosis.tcpProbe.host || '-'}:${terminal.diagnosis.tcpProbe.port || '-'} / ${terminal.diagnosis.tcpProbe.durationMs ?? '-'}ms${terminal.diagnosis.tcpProbe.message ? ` / ${terminal.diagnosis.tcpProbe.message}` : ''}` : '',
    '',
    '$ ' + (terminal.command || command),
    '',
    terminal.stdout ? `stdout:\n${terminal.stdout}` : 'stdout:',
    '',
    terminal.stderr ? `stderr:\n${terminal.stderr}` : 'stderr:'
  ].join('\n') : 'No terminal run yet.';
  return `
    <section class="oversea-terminal" data-status="${escapeHtml(normalizeStageStatus(status))}">
      <div class="section-title compact-title">
        <h4>Remote Terminal</h4>
        <span>${escapeHtml(status)}</span>
      </div>
      <div class="terminal-toolbar">
        <button class="secondary-button" type="button" data-oversea-terminal-template="inspect">Inspect</button>
        <button class="secondary-button" type="button" data-oversea-terminal-template="installDocker">Install Docker</button>
        <button class="secondary-button" type="button" data-oversea-terminal-template="stackStatus">Stack Status</button>
      </div>
      <textarea class="terminal-input" data-oversea-terminal-input spellcheck="false">${escapeHtml(command)}</textarea>
      <div class="terminal-actions">
        <button class="primary-button" type="button" data-oversea-terminal-run ${state.overseaTerminalBusy || state.overseaRecoveryBusy ? 'disabled' : ''}>
          ${state.overseaTerminalBusy ? 'Running' : 'Run Command'}
        </button>
      </div>
      ${terminalHint ? `<div class="terminal-action-hint">${escapeHtml(terminalHint)}</div>` : ''}
      <pre class="terminal-screen">${escapeHtml(output)}</pre>
    </section>
  `;
}

function terminalActionHint(terminal) {
  const category = terminal?.diagnosis?.category;
  if (category === 'host-key') {
    return 'Host key is not pinned for this site alias. Open SSH Access, click Refresh Host Key, then rerun Inspect.';
  }
  if (category === 'auth') {
    return 'SSH reached the host but authentication failed. Open SSH Access, bootstrap the Internal-managed key with the one-time root password, or set an identity file that is already authorized on this host.';
  }
  return '';
}

function selectedOverseaSite() {
  const sites = overseaSitesWithDraft(asArray(state.overseaOverview?.sites));
  return sites.find((site) => site.siteId === state.selectedSiteId) || sites[0] || null;
}

function overseaRuntimeForSiteId(siteId) {
  const site = overseaSitesWithDraft(asArray(state.overseaOverview?.sites))
    .find((item) => item.siteId === siteId);
  const overseaCallbackBaseUrl = site?.runtime?.overseaCallbackBaseUrl || site?.sshProfile?.overseaCallbackBaseUrl || '';
  return {
    bandwidth: site?.sshProfile?.bandwidth || site?.runtime?.bandwidth || { mode: 'limited', upMbps: 30, downMbps: 30 },
    serverPorts: site?.runtime?.serverPorts || site?.sshProfile?.serverPorts || site?.mihomoSite?.serverPorts || '51288',
    exportPort: positiveNumberOrNull(site?.runtime?.exportPort) || positiveNumberOrNull(site?.sshProfile?.exportPort) || 3434,
    workerInternalBaseUrl: workerInternalBaseUrlForSite(site),
    overseaCallbackBaseUrl,
    callbackMode: site?.runtime?.callbackMode || (overseaCallbackBaseUrl ? 'remote-callback' : 'push-only')
  };
}

function workerInternalBaseUrlForSite(site) {
  return normalizeWorkerBaseValue(site?.runtime?.workerInternalBaseUrl)
    || normalizeWorkerBaseValue(site?.sshProfile?.workerInternalBaseUrl)
    || defaultWorkerInternalBaseUrl();
}

function overseaSitesWithDraft(sites) {
  const items = asArray(sites);
  const draft = state.siteDraft?.kind === 'oversea' ? state.siteDraft : null;
  if (!draft || items.some((site) => site.siteId === draft.siteId)) return items;
  return [draft, ...items];
}

function startNewSiteProfile(kind = 'oversea') {
  const siteKind = kind === 'domestic' ? 'domestic' : 'oversea';
  const siteId = nextDraftSiteId(siteKind);
  state.siteDraft = {
    siteId,
    kind: siteKind,
    host: '',
    status: 'draft',
    services: [],
    subscriptions: [],
    runtime: null,
    sshProfile: null,
    reachability: {
      verdict: 'profile-draft',
      currentBoundary: 'config-center'
    }
  };
  state.selectedSiteId = siteId;
  state.selectedSshProfileId = null;
  state.sshProfileBootstrap = null;
  state.sshProfileShadowSetup = null;
  state.sshProfileReadiness = null;
  state.sshRuntimePolicy = null;
  state.sshProfileFeedback = {
    kind: 'info',
    message: `Draft ${siteId}: enter host, save profile, then run Shadow Setup or Create Plan.`
  };
  fillNewSshProfileForm(siteKind, siteId);
  renderSshProfiles(state.sshProfiles);
  renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  renderInspector();
  focusSshProfilePanel();
}

function fillNewSshProfileForm(kind, siteId) {
  sshProfileId.value = '';
  sshProfileSiteId.value = siteId;
  sshProfileKind.value = kind;
  sshProfileHost.value = '';
  sshProfileUser.value = 'root';
  sshProfilePassword.value = '';
  sshProfileRotateKey.checked = false;
  sshProfilePort.value = '22';
  sshProfileHy2Ports.value = kind === 'oversea' ? '51288' : '';
  sshProfileHealthPort.value = kind === 'oversea' ? '3434' : '';
  if (sshProfileBandwidthMode) sshProfileBandwidthMode.value = 'limited';
  if (sshProfileBandwidthUp) sshProfileBandwidthUp.value = '30';
  if (sshProfileBandwidthDown) sshProfileBandwidthDown.value = '30';
  sshProfileWorkerInternalUrl.value = kind === 'oversea' ? defaultWorkerInternalBaseUrl() : '';
  sshProfileOverseaCallbackUrl.value = '';
  sshProfileStrict.value = 'yes';
  sshProfileBatchMode.value = 'yes';
  sshProfileTimeout.value = '30';
  sshProfileIdentity.value = '';
  sshProfileKnownHosts.value = '';
  sshProfileConfigFile.value = '';
  sshProfileHostKeyAlias.value = siteId;
  syncSshProfilePlanNetworkFields({ reset: true });
  renderSshProfileSaveState();
}

function nextDraftSiteId(kind) {
  const prefix = kind === 'domestic' ? 'domestic' : 'oversea';
  const existing = new Set([
    ...asArray(state.overseaOverview?.sites).map((site) => site.siteId),
    ...asArray(state.sshProfiles).filter((profile) => profile.kind === kind).map((profile) => profile.siteId)
  ].filter(Boolean));
  const first = `${prefix}-new`;
  if (!existing.has(first)) return first;
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${prefix}-new-${index}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${prefix}-new-${Date.now()}`;
}

function focusSshProfilePanel() {
  if (sshProfilePanel) sshProfilePanel.open = true;
  sshProfilePanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function focusSshProfileForSite(site) {
  if (!site?.siteId) return;
  syncSshProfileFormToSelectedSite(site.siteId, site.kind || state.deploymentKind);
  focusSshProfilePanel();
}

function sameHostPeerProfile(site) {
  if (!site?.host) return null;
  return asArray(state.sshProfiles)
    .filter((profile) => profile.kind === (site.kind || 'oversea')
      && profile.siteId !== site.siteId
      && profile.host === site.host
      && profile.status === 'active'
      && profile.identityFile)
    .sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')))[0] || null;
}

function copyHostSshCredentialToSite(site) {
  const peer = sameHostPeerProfile(site);
  if (!peer) return;
  const existing = inspectorSshProfile(site.kind || 'oversea', site.siteId);
  if (existing) {
    fillSshProfileForm(existing);
  } else {
    fillNewSshProfileForm(site.kind || 'oversea', site.siteId);
    sshProfileHost.value = site.host || peer.host || '';
    sshProfileUser.value = site.sshProfile?.sshUser || peer.sshUser || 'root';
    sshProfilePort.value = String(site.sshProfile?.sshPort || peer.sshPort || 22);
  }
  sshProfileIdentity.value = peer.identityFile || '';
  sshProfileKnownHosts.value = peer.knownHostsFile || '';
  sshProfileConfigFile.value = peer.sshConfigFile || '';
  sshProfileStrict.value = peer.strictHostKeyChecking || 'yes';
  sshProfileBatchMode.value = peer.batchMode || 'yes';
  sshProfileTimeout.value = String(peer.connectTimeoutSeconds || 30);
  state.sshProfileFeedback = {
    kind: 'info',
    message: `Copied SSH credential paths from ${peer.siteId}; save ${site.siteId} profile to continue.`
  };
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  focusSshProfilePanel();
}

function syncSshProfileFormToSelectedSite(siteId, kind) {
  const profile = asArray(state.sshProfiles)
    .filter((item) => item.kind === kind && item.siteId === siteId)
    .sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')))[0] || null;
  if (profile && (selectedSshProfileId() !== profile.profileId || !sshProfileFormMatchesProfile(profile))) {
    state.selectedSshProfileId = profile.profileId;
    fillSshProfileForm(profile);
    state.sshProfileReadiness = null;
    state.sshRuntimePolicy = null;
    renderSshProfileSaveState();
    renderSshProfileReadiness();
  } else if (
    !profile
    && (
      blankToNull(sshProfileSiteId.value) !== siteId
      || sshProfileKind.value !== kind
    )
  ) {
    sshProfileKind.value = kind;
    sshProfileSiteId.value = siteId;
    sshProfileHostKeyAlias.value = siteId;
    syncSshProfilePlanNetworkFields({ reset: true });
    renderSshProfileSaveState();
  }
}

function sshProfileFormMatchesProfile(profile) {
  return blankToNull(sshProfileId.value) === profile.profileId
    && blankToNull(sshProfileSiteId.value) === profile.siteId
    && sshProfileKind.value === profile.kind
    && blankToNull(sshProfileHost.value) === profile.host
    && (blankToNull(sshProfileUser.value) || 'root') === (profile.sshUser || 'root')
    && (positiveNumberOrNull(sshProfilePort.value) || 22) === (profile.sshPort || 22);
}

function siteDescription(kind) {
  return kind === 'domestic'
    ? 'WG relay / H2I / Internal DNS path, normally a single active Domestic slot.'
    : 'hysteria2 access stack on a remote Ubuntu host, managed by Internal.';
}

function renderFoundationGrid(overview) {
  const cards = internalFoundationCards(overview || {});
  const activeId = internalSubsectionMeta[state.adminSubsection] ? state.adminSubsection : 'overview';
  const active = cards.find((card) => card.id === activeId)
    || cards.find((card) => card.id === 'overview')
    || cards[0];
  if (awxProviderPanel) {
    awxProviderPanel.hidden = activeId !== 'awx-provider';
    if (activeId === 'awx-provider') awxProviderPanel.open = true;
  }
  if (activeId !== 'user-center' && state.userCenter.drawer) {
    closeUserEditorDrawer();
  }
  if (activeId !== 'release' && state.releaseCenter.drawer) {
    closeReleaseCenterDrawer();
  }
  if (activeId !== 'dns' && state.dnsCenter.drawer) {
    closeDnsRouteEditorDrawer();
  }
  const scopeCard = `
    <article class="foundation-scope-card">
      <div>
        <span class="site-kind">Internal</span>
        <strong>${escapeHtml(active.title)}</strong>
        <p>${escapeHtml(active.description)}</p>
      </div>
      <span>${escapeHtml(String(active.value))}</span>
    </article>
  `;
  const identityRoot = document.getElementById('identity-applications-panel');
  identityRoot.hidden = activeId !== 'identity-applications';
  foundationGrid.hidden = activeId === 'identity-applications';
  if (activeId === 'identity-applications') {
    identityApplicationsPanel.show();
    return;
  }
  let body = '';
  if (activeId === 'overview') {
    body = renderInternalOverview(cards, overview || {});
  } else if (activeId === 'user-center') {
    body = renderUserCenterPanel();
  } else if (activeId === 'rbac') {
    body = renderRbacPanel() + renderPermissionRegistryPanel() + renderExternalSystemContractPanel();
  } else if (activeId === 'config-center') {
    body = renderConfigCenterPanel(overview || {});
  } else if (activeId === 'dns') {
    body = renderDnsCenterPanel();
  } else if (activeId === 'awx-provider') {
    body = renderOptionalAwxProviderPanel();
  } else if (activeId === 'release') {
    body = renderReleaseCenterPanel();
  } else {
    body = renderInternalModulePanel(activeId, overview || {});
  }
  foundationGrid.innerHTML = scopeCard + body;
  for (const card of foundationGrid.querySelectorAll('[data-internal-module]')) {
    card.addEventListener('click', () => {
      state.adminMenu = 'internal';
      state.adminSection = 'foundations';
      state.adminSubsection = internalSubsectionMeta[card.dataset.internalModule] ? card.dataset.internalModule : 'overview';
      state.adminNavCollapsed[activeAdminWorkspaceGroup()] = false;
      renderAdminShell();
      renderFoundationGrid(state.dashboard?.overview || overview || {});
      renderInspector();
    });
  }
  const bootstrapUsers = foundationGrid.querySelector('[data-user-bootstrap]');
  if (bootstrapUsers) bootstrapUsers.addEventListener('click', () => void bootstrapUserCenterFromAdmin());
  const newUser = foundationGrid.querySelector('[data-user-new]');
  foundationGrid.querySelector('[data-registration]')?.addEventListener('click', () => registrationUi.open());
  if (newUser) newUser.addEventListener('click', () => openUserEditorDrawer('create'));
  const userDefaultOversea = foundationGrid.querySelector('[data-user-default-oversea]');
  if (userDefaultOversea) {
    userDefaultOversea.addEventListener('change', () => {
      state.userCenter.defaultOverseaOnCreate = userDefaultOversea.checked;
      renderUserCenterSurfaces();
    });
  }
  const userImportFile = foundationGrid.querySelector('[data-user-import-file]');
  if (userImportFile) {
    userImportFile.addEventListener('change', () => {
      const file = userImportFile.files?.[0];
      userImportFile.value = '';
      void importUserCenterJsonFile(file);
    });
  }
  const userSearch = foundationGrid.querySelector('[data-user-filter="search"]');
  if (userSearch) {
    userSearch.addEventListener('input', () => {
      const cursor = userSearch.selectionStart;
      userCenterFilters().search = userSearch.value;
      renderFoundationGrid(state.dashboard?.overview || overview || {});
      requestAnimationFrame(() => {
        const nextSearch = foundationGrid.querySelector('[data-user-filter="search"]');
        nextSearch?.focus?.();
        if (typeof cursor === 'number') nextSearch?.setSelectionRange?.(cursor, cursor);
      });
    });
  }
  bindUserDropdownControls(foundationGrid);
  for (const row of foundationGrid.querySelectorAll('[data-user-select]')) {
    row.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      openUserEditorDrawer('edit', row.dataset.userSelect);
    });
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openUserEditorDrawer('edit', row.dataset.userSelect);
    });
  }
  for (const button of foundationGrid.querySelectorAll('[data-user-open]')) {
    button.addEventListener('click', () => openUserEditorDrawer('edit', button.dataset.userOpen));
  }
  for (const button of foundationGrid.querySelectorAll('[data-user-sync]')) {
    button.addEventListener('click', () => {
      const entitlement = entitlementForUser(button.dataset.userSync);
      void syncUserOverseaRuntimeFromAdmin({
        userId: button.dataset.userSync,
        siteIds: asArray(entitlement?.siteIds)
      });
    });
  }
  const systemSubscriptionsRow = foundationGrid.querySelector('[data-system-subscriptions-select]');
  if (systemSubscriptionsRow) {
    systemSubscriptionsRow.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      openSystemSubscriptionsDrawer();
    });
    systemSubscriptionsRow.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openSystemSubscriptionsDrawer();
    });
  }
  const openSystemSubscriptions = foundationGrid.querySelector('[data-system-subscriptions-open]');
  if (openSystemSubscriptions) {
    openSystemSubscriptions.addEventListener('click', () => openSystemSubscriptionsDrawer());
  }
  renderUserEditorDrawer();
  bindReleaseCenterControls(foundationGrid);
  renderReleaseCenterDrawer();
  bindDnsCenterControls(foundationGrid);
  renderDnsRouteEditorDrawer();
  bindSecretCenterControls(foundationGrid);
  bindDomesticRuntimeControls(foundationGrid);
  bindRelayEnrollmentControls(foundationGrid);
}

function internalFoundationCards(overview) {
  return [
    { id: 'identity-applications', title: '统一认证', value: 'Auth', description: '登记接入应用，查看可信域名、回调与 Auth 发布状态。' },
    {
      id: 'overview',
      title: 'Control Plane',
      value: overview.siteSlotPlans || 0,
      description: 'Internal 是 User、RBAC、Config、DNS、Release、Runner 和 Evidence 的唯一真相。'
    },
    {
      id: 'user-center',
      title: 'User Center',
      value: overview.userCenterUsers || 0,
      description: '用户、服务账号、设备身份、初始 Internal01-09 预留。'
    },
    {
      id: 'rbac',
      title: 'RBAC',
      value: overview.permissionGrants || 0,
      description: 'Admin action scopes、角色授权、审批确认和门禁边界。'
    },
    {
      id: 'config-center',
      title: 'Config Center',
      value: overview.configPolicySnapshots || 0,
      description: 'SSH Profile、runtime policy、订阅 authority、配置快照。'
    },
    {
      id: 'dns',
      title: 'DNS',
      value: overview.dnsZoneSnapshots || 0,
      description: '业务域名 routes、Internal CoreDNS snapshot、PAC/DNS edge 协同。'
    },
    {
      id: 'mihomo',
      title: 'Mihomo Authority',
      value: overview.siteSlotPlans || 0,
      description: 'Oversea hysteria2 / mihomo 订阅源由 Internal 生成。'
    },
    {
      id: 'release',
      title: 'Release Center',
      value: overview.releaseManagementPlans || 0,
      description: 'artifact、版本、release notes、灰度、回滚。'
    },
    {
      id: 'e2e-gate',
      title: 'E2E Gate',
      value: overview.testRuns || 0,
      description: 'E2E、synthetic probe、runner output、截图和配置快照。'
    },
    {
      id: 'observability',
      title: 'Observability',
      value: consoleEvidenceTotal(state.dashboard?.siteSlotPipelines || []),
      description: 'H / D / I / O 链路 trace、log、metric、evidence。'
    },
    {
      id: 'admin-runner',
      title: 'Admin / Runner',
      value: overview.siteSlotPlans || 0,
      description: '三维拓扑、Action Gates、worker job、rollback 和日志证据。'
    },
    {
      id: 'sdk-gateway',
      title: 'SDK Gateway',
      value: overview.sdkGatewayRoutes || 0,
      description: 'Launcher、AppCenter 应用和其他系统的统一 SDK 契约。'
    },
    {
      id: 'awx-provider',
      title: 'AWX Provider',
      value: overview.awxProviderConfigs || 0,
      description: '可选外部执行 provider；Oversea 默认不依赖 AWX。'
    }
  ];
}

function renderInternalOverview(cards, overview) {
  const groups = [
    {
      title: 'Identity & Access',
      summary: '用户、设备、服务账号、权限目录和 Action Gate 的入口。',
      ids: ['user-center', 'rbac', 'identity-applications']
    },
    {
      title: 'Runtime Authority',
      summary: '配置、DNS、mihomo 订阅和 Launcher Network 消费的快照。',
      ids: ['config-center', 'dns', 'mihomo']
    },
    {
      title: 'Release & Evidence',
      summary: '发版、灰度、回滚、E2E、观测证据和发布门禁。',
      ids: ['release', 'e2e-gate', 'observability']
    },
    {
      title: 'Execution & Integration',
      summary: 'Admin/Runner、SDK Gateway，以及可选 AWX provider。',
      ids: ['admin-runner', 'sdk-gateway', 'awx-provider']
    }
  ];
  const byId = new Map(cards.map((card) => [card.id, card]));
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Internal capability map</h4>
          <p>左侧二级导航是运营入口；这里按控制面职责把子系统串成一张完整地图。</p>
        </div>
        <span>${escapeHtml(String(cards.length - 1))} modules</span>
      </div>
      <div class="foundation-module-groups">
        ${groups.map((group) => `
          <article class="foundation-module-group">
            <div class="foundation-module-group-head">
              <strong>${escapeHtml(group.title)}</strong>
              <span>${escapeHtml(group.summary)}</span>
            </div>
            <div class="foundation-module-buttons">
              ${group.ids.map((id) => {
                const card = byId.get(id);
                if (!card) return '';
                return `
                  <button class="foundation-card compact ${state.adminSubsection === id ? 'is-selected' : ''}" type="button" data-internal-module="${escapeHtml(id)}">
                    <strong>${escapeHtml(card.title)}</strong>
                    <span>${escapeHtml(String(card.value))}</span>
                    <p>${escapeHtml(card.description)}</p>
                  </button>
                `;
              }).join('')}
            </div>
          </article>
        `).join('')}
      </div>
    </section>
    <section class="foundation-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Source of truth</h4>
          <p>Internal 统一保存结构化事实，Domestic / Oversea 只接收经过门禁的 artifact 和配置。</p>
        </div>
      </div>
      <div class="foundation-kpi-grid">
        ${renderFoundationKpi('Users', overview.userCenterUsers || 0, 'User Center subjects')}
        ${renderFoundationKpi('Scopes', overview.permissionGrants || 0, 'RBAC grants')}
        ${renderFoundationKpi('Configs', overview.configPolicySnapshots || 0, 'snapshot versions')}
        ${renderFoundationKpi('Evidence', consoleEvidenceTotal(state.dashboard?.siteSlotPipelines || []), 'linked records')}
      </div>
    </section>
    <section class="foundation-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Operating model</h4>
          <p>每个接入系统都按同一模型暴露用户、权限、配置、测试、发布和证据。</p>
        </div>
      </div>
      ${renderFoundationRows([
        ['Register', '系统提交 manifest / SDK 契约 / 权限目录', 'Config Center'],
        ['Authorize', 'User Center subject + RBAC scope + Action Gate', 'RBAC'],
        ['Release', 'artifact、灰度策略、E2E gate 和回滚点', 'Release Center'],
        ['Observe', 'trace、log、metric、截图、配置快照', 'Observability']
      ])}
    </section>
  `;
}

function renderFoundationKpi(label, value, hint) {
  return `
    <article class="foundation-kpi">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value))}</strong>
      <small>${escapeHtml(hint)}</small>
    </article>
  `;
}

function formatLeaseRange(start, end) {
  if (!start && !end) return '-';
  if (!end || start === end) return start || end || '-';
  return `${start || '-'}-${end}`;
}

function renderFoundationRows(rows) {
  return `
    <div class="foundation-table">
      ${rows.map((row) => `
        <article class="foundation-table-row">
          <strong>${escapeHtml(row[0])}</strong>
          <span>${escapeHtml(row[1])}</span>
          <small>${escapeHtml(row[2])}</small>
        </article>
      `).join('')}
    </div>
  `;
}

function roleById(roleId) {
  return asArray(state.userCenter.roles).find((role) => role.roleId === roleId) || null;
}

function roleLabel(roleId) {
  const role = roleById(roleId);
  return role?.displayName || roleId;
}

function scopesForRoleIds(roleIds) {
  return [...new Set(asArray(roleIds).flatMap((roleId) => asArray(roleById(roleId)?.scopes)))];
}

function userKind(user) {
  const roles = asArray(user.roleIds);
  if (roles.some((role) => role.includes('admin'))) return 'Admin';
  if (roles.some((role) => role.includes('service'))) return 'Service';
  return 'Human';
}

function userEnabledServices(user) {
  const roleIds = asArray(user.roleIds);
  if (roleIds.some((role) => role.includes('admin'))) {
    return ['Launcher', 'AppCenter', 'H2O', 'Oversea', 'Release'];
  }
  if (roleIds.some((role) => role.includes('service'))) {
    return ['SDK Gateway', 'Config API', 'Evidence API'];
  }
  return ['Launcher', 'AppCenter', 'H2O', 'Oversea'];
}

function userInternalUsage(user) {
  const scopes = scopesForRoleIds(user.roleIds);
  if (scopes.some((scope) => scope.includes('admin') || scope.includes('site-slot'))) return 'Admin / Runner / Release';
  if (scopes.some((scope) => scope.includes('sdk') || scope.includes('config'))) return 'SDK Gateway / Config';
  return 'Launcher Network / AppCenter';
}

function userOverseaAccess(user) {
  const entitlement = entitlementForUser(user.userId);
  if (entitlement?.status === 'active') {
    const pending = asArray(entitlement.accounts).filter((account) => (
      account.runtimeSync?.requiredAction === 'run-user-oversea-remote-sync'
      || account.runtimeSync?.requiredAction === 'run-oversea-install-sync'
    )).length;
    return pending ? `${pending} pending sync` : `${asArray(entitlement.siteIds).length} assigned`;
  }
  const sites = overseaAuthoritySites();
  const roleIds = asArray(user.roleIds);
  if (!sites.length) return 'no site registered';
  if (roleIds.some((role) => role.includes('admin') || role.includes('user'))) {
    return `${sites.length} site group${sites.length > 1 ? 's' : ''} eligible`;
  }
  return 'policy gated';
}

function entitlementForUser(userId) {
  return asArray(state.userCenter.overseaEntitlements)
    .find((entitlement) => entitlement.userId === userId) || null;
}

function userOverseaSubscriptionUrl(userId) {
  if (!userId) return '';
  return `${normalizedServerBase()}/internal/v1/user-center/users/${encodeURIComponent(userId)}/oversea/subscription.yaml`;
}

function renderChipList(items, tone = 'neutral') {
  const list = asArray(items).filter(Boolean);
  if (!list.length) return '<span class="foundation-chip" data-tone="muted">-</span>';
  return `
    <span class="foundation-chip-row">
      ${list.map((item) => `<span class="foundation-chip" data-tone="${escapeHtml(tone)}">${escapeHtml(item)}</span>`).join('')}
    </span>
  `;
}

function filteredUserCenterUsers() {
  const filter = userCenterFilters();
  const query = String(filter.search || '').trim().toLowerCase();
  return asArray(state.userCenter.users).filter((user) => {
    const profile = user.profile || {};
    const haystack = [
      user.displayName,
      user.account,
      user.email,
      user.userId,
      user.status,
      userKind(user),
      profile.title,
      profile.department,
      profile.location,
      profile.address,
      user.credential?.hasPassword ? 'password local-password' : '',
      ...asArray(user.roleIds).map(roleLabel)
    ].filter(Boolean).join(' ').toLowerCase();
    const matchesQuery = !query || haystack.includes(query);
    const matchesRole = !filter.roleId || filter.roleId === 'all' || asArray(user.roleIds).includes(filter.roleId);
    const matchesStatus = !filter.status || filter.status === 'all' || user.status === filter.status;
    return matchesQuery && matchesRole && matchesStatus;
  });
}

function userRoleDropdownOptions(includeAll = false) {
  const roles = asArray(state.userCenter.roles);
  return [
    ...(includeAll ? [{ value: 'all', label: 'All roles' }] : []),
    ...roles.map((role) => ({
      value: role.roleId,
      label: role.displayName || role.roleId
    }))
  ];
}

function userStatusDropdownOptions() {
  return [
    { value: 'all', label: 'All status' },
    { value: 'active', label: 'active' },
    { value: 'disabled', label: 'disabled' }
  ];
}

function userDropdownLabel(options, selectedValue, fallback = '-') {
  const selected = options.find((option) => option.value === selectedValue);
  return selected?.label || fallback;
}

function renderUserDropdown({ id, field, value, options, label, disabled = false }) {
  const normalized = asArray(options).filter((option) => option && option.value);
  const selected = value || normalized[0]?.value || '';
  return `<select id="${escapeHtml(id)}" data-placeholder="${escapeHtml(label || '请选择')}" data-user-choice-field="${escapeHtml(field)}" aria-label="${escapeHtml(field === 'filter:roleId' ? '角色' : field === 'filter:status' ? '账号状态' : '用户角色')}" ${disabled ? 'disabled' : ''}>
    ${normalized.map(option => `<option value="${escapeHtml(option.value)}" ${option.value === selected ? 'selected' : ''}>${escapeHtml(option.label || option.value)}</option>`).join('')}
  </select>`;
}

function renderUserStatusBadge(status) {
  const normalized = status === 'disabled' ? 'disabled' : 'active';
  return `<mark data-kind="${escapeHtml(normalized)}">${escapeHtml(normalized)}</mark>`;
}

function systemSubscriptionsVisible() {
  const catalog = state.userCenter.systemSubscriptions;
  if (!catalog?.account) return false;
  const filter = userCenterFilters();
  const query = String(filter.search || '').trim().toLowerCase();
  const haystack = [
    catalog.account.accountId,
    catalog.account.displayName,
    'system account subscription control plane unlimited 7788 manual url basic direct ip',
    ...asArray(catalog.subscriptions).flatMap((item) => [item.label, item.siteId, item.status])
  ].filter(Boolean).join(' ').toLowerCase();
  const matchesQuery = !query || haystack.includes(query);
  const matchesRole = !filter.roleId || filter.roleId === 'all';
  const matchesStatus = !filter.status || filter.status === 'all' || filter.status === 'active';
  return matchesQuery && matchesRole && matchesStatus;
}

function renderSystemSubscriptionsRow() {
  const catalog = state.userCenter.systemSubscriptions;
  if (!catalog?.account || !systemSubscriptionsVisible()) return '';
  const summary = catalog.summary || {};
  const total = Number(summary.total || asArray(catalog.subscriptions).length);
  const ready = Number(summary.ready || 0);
  const pending = Number(summary.pending || 0);
  const selected = state.userCenter.drawer?.mode === 'system-subscriptions';
  return `
    <article class="app-table-row system-subscription-row ${selected ? 'is-selected' : ''}" data-system-subscriptions-select tabindex="0">
      <span>
        <strong>subscriptions</strong>
        <small>System subscriptions · no login</small>
      </span>
      <span>
        <strong>System account</strong>
        <small>Immutable / pinned</small>
      </span>
      <span>${renderChipList(['Subscription', 'Oversea'], 'info')}</span>
      <span>
        <strong>Control plane</strong>
        <small>ops-token only / no password login</small>
      </span>
      <span>
        <strong>${escapeHtml(`${ready}/${total} ready`)}</strong>
        <small>${escapeHtml(pending ? `${pending} pending sync` : 'Direct IP · HTTP Basic')}</small>
      </span>
      <span>${renderUserStatusBadge('active')}</span>
      <span class="app-table-actions">
        <button class="secondary-button" type="button" data-system-subscriptions-open>Open</button>
      </span>
    </article>
  `;
}

function renderUserCenterPanel() {
  const users = asArray(state.userCenter.users);
  const filteredUsers = filteredUserCenterUsers();
  const systemRow = renderSystemSubscriptionsRow();
  const filter = userCenterFilters();
  const feedback = state.userCenter.feedback;
  const roleOptions = userRoleDropdownOptions(true);
  const statusOptions = userStatusDropdownOptions();
  return `
    <section class="foundation-panel foundation-wide user-workbench">
      <div class="app-catalog-toolbar user-catalog-toolbar">
        <div>
          <span class="site-kind">User Center</span>
          <strong>User registry</strong>
          <small>用户、服务账号、设备身份和 User scoped service access.</small>
        </div>
        <div class="app-catalog-controls user-catalog-controls">
          <input data-user-filter="search" value="${escapeHtml(filter.search || '')}" autocomplete="off" placeholder="Search user..." />
          ${renderUserDropdown({
            id: 'user-filter-role',
            field: 'filter:roleId',
            value: filter.roleId || 'all',
            options: roleOptions,
            label: userDropdownLabel(roleOptions, filter.roleId || 'all', 'All roles')
          })}
          ${renderUserDropdown({
            id: 'user-filter-status',
            field: 'filter:status',
            value: filter.status || 'all',
            options: statusOptions,
            label: userDropdownLabel(statusOptions, filter.status || 'all', 'All status')
          })}
          <label class="foundation-checkbox-option user-default-oversea">
            <input type="checkbox" data-user-default-oversea ${state.userCenter.defaultOverseaOnCreate ? 'checked' : ''} ${overseaAuthoritySites().length ? '' : 'disabled'} />
            <span>Default Oversea</span>
          </label>
          <label class="secondary-button user-import-button ${state.userCenter.importBusy ? 'is-disabled' : ''}">
            ${state.userCenter.importBusy ? 'Importing' : 'Import JSON'}
            <input type="file" accept="application/json,.json" data-user-import-file ${state.userCenter.importBusy ? 'disabled' : ''} />
          </label>
          <button class="secondary-button" type="button" data-user-bootstrap ${state.userCenter.busy ? 'disabled' : ''} title="Initialize User Center seed records">Bootstrap</button>
          <button class="primary-button" type="button" data-user-new ${state.userCenter.busy ? 'disabled' : ''}>New User</button>
          <button class="secondary-button" type="button" data-registration>注册与邀请</button>
        </div>
      </div>
      <div class="user-workbench-meta">
        <span>${escapeHtml(String(filteredUsers.length + (systemRow ? 1 : 0)))} shown</span>
        <span>${escapeHtml(`${users.length} users${state.userCenter.systemSubscriptions?.account ? ' + 1 system account' : ''}`)}</span>
        ${feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</span>` : ''}
        ${state.userCenter.importFeedback ? `<span class="profile-feedback" data-kind="${escapeHtml(state.userCenter.importFeedback.kind)}">${escapeHtml(state.userCenter.importFeedback.message)}</span>` : ''}
      </div>
      <div class="app-table user-admin-table">
        <article class="app-table-row is-header">
          <strong>User</strong>
          <span>Role</span>
          <span>Services</span>
          <span>Internal usage</span>
          <span>Oversea</span>
          <span>Status</span>
          <b>Actions</b>
        </article>
        ${systemRow}
        ${filteredUsers.map((user) => {
          const entitlement = entitlementForUser(user.userId);
          const syncDisabled = state.userCenter.overseaBusy
            || state.userCenter.overseaSyncBusy
            || !asArray(entitlement?.accounts).length;
          const identityLine = [user.account, user.email].filter(Boolean).join(' / ') || user.userId;
          const credentialLine = user.credential?.hasPassword
            ? `local password / ${user.credential.passwordUpdatedAt || 'set'}`
            : 'no local password';
          return `
          <article class="app-table-row ${user.userId === state.userCenter.drawer?.userId ? 'is-selected' : ''}" data-user-select="${escapeHtml(user.userId)}" tabindex="0">
            <span>
              <strong>${escapeHtml(user.displayName || user.userId)}</strong>
              <small>${escapeHtml(identityLine)}</small>
            </span>
            <span>
              <strong>${escapeHtml(asArray(user.roleIds).map(roleLabel).join(' / ') || '-')}</strong>
              <small>${escapeHtml(userKind(user))}</small>
            </span>
            <span>${renderChipList(userEnabledServices(user).slice(0, 3), 'success')}</span>
            <span>
              <strong>${escapeHtml(userInternalUsage(user))}</strong>
              <small>${escapeHtml(credentialLine)}</small>
            </span>
            <span>
              <strong>${escapeHtml(userOverseaAccess(user))}</strong>
              <small>${escapeHtml(asArray(entitlement?.siteIds).join(' / ') || 'not assigned')}</small>
            </span>
            <span>${renderUserStatusBadge(user.status)}</span>
            <span class="app-table-actions">
              <button class="secondary-button" type="button" data-user-open="${escapeHtml(user.userId)}">Open</button>
              <button class="secondary-button" type="button" data-user-sync="${escapeHtml(user.userId)}" ${syncDisabled ? 'disabled' : ''}>Sync</button>
            </span>
          </article>
        `; }).join('') || (systemRow ? '' : '<div class="empty-state">No users match the current filters.</div>')}
      </div>
    </section>
  `;
}

function releaseCenterFilters() {
  if (!state.releaseCenter.filter) {
    state.releaseCenter.filter = { search: '', channel: 'all', status: 'all', artifactKind: 'all' };
  }
  return state.releaseCenter.filter;
}

function releaseCenterPlans() {
  return asArray(state.dashboard?.latestReleasePlans);
}

function releasePlanById(planId) {
  return releaseCenterPlans().find((plan) => plan?.planId === planId) || null;
}

function releaseDecisionList(plan) {
  return [plan?.components?.launcher, plan?.components?.app].filter(Boolean);
}

function releasePlanArtifacts(plan) {
  const artifacts = asArray(plan?.artifacts);
  if (artifacts.length) return artifacts;
  return releaseDecisionList(plan)
    .filter((decision) => decision.updateAvailable)
    .map((decision) => ({
      artifactId: `${plan.planId}-${decision.componentId}`,
      kind: decision.componentKind,
      componentId: decision.componentId,
      version: decision.targetVersion,
      source: 'internal-postgres',
      activation: decision.updateMode === 'mandatory' ? 'installer-manual' : 'hot-auto',
      autoApply: decision.updateMode === 'automatic',
      restartRequired: decision.updateMode === 'mandatory',
      requiredAppRestart: decision.updateMode === 'mandatory'
    }));
}

function releasePlanStatus(plan) {
  if (releasePlanIsWithdrawn(plan)) return 'withdrawn';
  const gate = plan?.test?.gate?.verdict || 'blocked';
  if (gate === 'failed') return 'failed';
  if (gate === 'blocked') return 'blocked';
  if (plan?.decisions?.readyToPromote) return 'ready';
  if (releaseDecisionList(plan).some((decision) => decision.updateAvailable)) return 'planned';
  if (releasePlanHasSameVersionArtifact(plan)) return 'registered';
  return 'idle';
}

function releasePlanHasSameVersionArtifact(plan) {
  const decisions = releaseDecisionList(plan);
  if (!decisions.length || !decisions.every((decision) => decision.updateAvailable === false
    && decision.currentVersion && decision.currentVersion === decision.targetVersion)) return false;
  return asArray(plan?.artifacts).some((artifact) => artifact.url?.trim() && artifact.digest?.trim()
    && decisions.some((decision) => artifact.componentId === decision.componentId
      && artifact.kind === decision.componentKind && artifact.version === decision.targetVersion));
}

function releasePlanIsWithdrawn(plan) {
  return typeof plan?.withdrawnAt === 'string' && Boolean(plan.withdrawnAt.trim());
}

function releaseStatusLabel(status) {
  const labels = {
    withdrawn: '已撤销',
    registered: '已登记',
    ready: 'ready',
    planned: 'planned',
    blocked: 'blocked',
    failed: 'failed',
    idle: 'idle'
  };
  return labels[status] || status || 'unknown';
}

function renderReleaseStatusBadge(status) {
  return `<mark data-kind="${escapeHtml(status)}">${escapeHtml(releaseStatusLabel(status))}</mark>`;
}

function releaseArtifactKinds(plan) {
  return releasePlanArtifacts(plan)
    .map((artifact) => artifact.kind || artifact.componentKind)
    .filter(Boolean);
}

function releaseArtifactSummary(artifact) {
  const kind = artifact?.kind || artifact?.componentKind || 'artifact';
  const target = [releasePlatformLabel(artifact?.platform), artifact?.arch]
    .filter(Boolean)
    .join('/');
  return target ? `${kind} · ${target}` : kind;
}

function releasePlatformLabel(platform) {
  if (platform === 'darwin') return 'macOS';
  if (platform === 'win32') return 'Windows';
  if (platform === 'linux') return 'Linux';
  return platform || '';
}

function releaseArtifactSize(sizeBytes) {
  const bytes = Number(sizeBytes);
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${unit}`;
}

function releaseDeliveryLabel(plan) {
  const activation = plan?.activation || {};
  if (activation.majorUpdateRequiresInstaller) return 'full installer';
  if (plan?.deliveryMode === 'silent-download-next-start') return 'silent / next start';
  if (activation.restartAfterApply) return 'staged restart';
  if (activation.hotUpdateAuto) return 'hot auto';
  return 'manual review';
}

function releaseComponentSummary(plan) {
  const decisions = releaseDecisionList(plan);
  return decisions.map((decision) => `${decision.componentId} ${decision.currentVersion}->${decision.targetVersion}`).join(' / ') || '-';
}

function filteredReleaseCenterPlans() {
  const filter = releaseCenterFilters();
  const search = (filter.search || '').trim().toLowerCase();
  return releaseCenterPlans().filter((plan) => {
    const status = releasePlanStatus(plan);
    const artifactKinds = releaseArtifactKinds(plan);
    const haystack = [
      plan.planId,
      plan.releaseId,
      plan.productId,
      plan.channel,
      plan.createdBy,
      releaseComponentSummary(plan),
      artifactKinds.join(' ')
    ].filter(Boolean).join(' ').toLowerCase();
    if (search && !haystack.includes(search)) return false;
    if (filter.channel !== 'all' && plan.channel !== filter.channel) return false;
    if (filter.status !== 'all' && status !== filter.status) return false;
    if (filter.artifactKind !== 'all' && !artifactKinds.includes(filter.artifactKind)) return false;
    return true;
  });
}

function renderReleaseCenterPanel() {
  const plans = releaseCenterPlans();
  const filteredPlans = filteredReleaseCenterPlans();
  const filter = releaseCenterFilters();
  const channels = [...new Set(plans.map((plan) => plan.channel).filter(Boolean))];
  const artifactKinds = [...new Set(plans.flatMap((plan) => releaseArtifactKinds(plan)).filter(Boolean))];
  const feedback = state.releaseCenter.feedback;
  return `
    <section class="foundation-panel foundation-wide user-workbench release-workbench">
      <div class="app-catalog-toolbar user-catalog-toolbar release-catalog-toolbar">
        <div>
          <span class="site-kind">Release Center</span>
          <strong>Release registry</strong>
          <small>MX-H2I、Luopan 和其他 standalone launcher 的安装器与热更都由 Internal 决策。</small>
        </div>
        <div class="app-catalog-controls user-catalog-controls release-catalog-controls">
          <input data-release-filter="search" value="${escapeHtml(filter.search || '')}" autocomplete="off" placeholder="Search release..." />
          <select data-release-filter="channel" aria-label="Release channel">
            <option value="all" ${filter.channel === 'all' ? 'selected' : ''}>All channels</option>
            ${channels.map((channel) => `<option value="${escapeHtml(channel)}" ${filter.channel === channel ? 'selected' : ''}>${escapeHtml(channel)}</option>`).join('')}
          </select>
          <select data-release-filter="status" aria-label="Release status">
            ${['all', 'ready', 'withdrawn', 'registered', 'planned', 'blocked', 'failed', 'idle'].map((status) => `<option value="${escapeHtml(status)}" ${filter.status === status ? 'selected' : ''}>${escapeHtml(status === 'all' ? 'All status' : releaseStatusLabel(status))}</option>`).join('')}
          </select>
          <select data-release-filter="artifactKind" aria-label="Artifact kind">
            <option value="all" ${filter.artifactKind === 'all' ? 'selected' : ''}>All artifacts</option>
            ${artifactKinds.map((kind) => `<option value="${escapeHtml(kind)}" ${filter.artifactKind === kind ? 'selected' : ''}>${escapeHtml(kind)}</option>`).join('')}
          </select>
          <button class="secondary-button" type="button" data-release-refresh ${state.releaseCenter.busy ? 'disabled' : ''}>Refresh plans</button>
          <button class="secondary-button" type="button" data-release-upload ${state.releaseCenter.busy ? 'disabled' : ''}>Upload version</button>
          <button class="secondary-button" type="button" data-release-create="hot" ${state.releaseCenter.busy ? 'disabled' : ''}>Upload renderer</button>
          <button class="secondary-button" type="button" data-release-create="asar" ${state.releaseCenter.busy ? 'disabled' : ''}>Upload ASAR</button>
          <button class="primary-button" type="button" data-release-create="installer" ${state.releaseCenter.busy ? 'disabled' : ''}>Upload installer</button>
        </div>
      </div>
      <div class="user-workbench-meta">
        <span>${escapeHtml(String(filteredPlans.length))} shown</span>
        <span>${escapeHtml(String(plans.length))} total</span>
        ${feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</span>` : ''}
      </div>
      <div class="release-strategy-strip">
        ${renderReleaseStrategyFact('Update source', 'Internal/Postgres', 'clients never resolve npm directly')}
        ${renderReleaseStrategyFact('Hot path', 'auto + toast', 'UI, npm, asar, config, feature flag')}
        ${renderReleaseStrategyFact('Major path', 'manual installer', 'DMG / EXE with signature and restart')}
        ${renderReleaseStrategyFact('Connection guard', 'safe mode', 'no WG / PAC mutation while checking updates')}
      </div>
      <div class="app-table user-admin-table release-admin-table">
        <article class="app-table-row is-header">
          <strong>Release</strong>
          <span>Components</span>
          <span>Artifacts</span>
          <span>Rollout</span>
          <span>Gate</span>
          <span>Status</span>
          <b>Actions</b>
        </article>
        ${filteredPlans.map((plan) => {
          const artifacts = releasePlanArtifacts(plan);
          const status = releasePlanStatus(plan);
          const rollout = plan.rollout || {};
          return `
            <article class="app-table-row ${plan.planId === state.releaseCenter.drawer?.planId ? 'is-selected' : ''}" data-release-select="${escapeHtml(plan.planId)}" tabindex="0">
              <span>
                <strong>${escapeHtml(plan.releaseId || plan.planId)}</strong>
                <small>${escapeHtml(`${plan.productId || 'legacy'} / ${plan.channel || 'shadow'} / ${formatTime(plan.createdAt)}`)}</small>
              </span>
              <span>
                <strong>${escapeHtml(releaseComponentSummary(plan))}</strong>
                <small>${escapeHtml(releaseDeliveryLabel(plan))}</small>
              </span>
              <span>${renderChipList(artifacts.map(releaseArtifactSummary).slice(0, 3), 'info')}</span>
              <span>
                <strong>${escapeHtml(releasePlanIsWithdrawn(plan) ? '已停止分发' : `${rollout.strategy || 'gray'} ${rollout.percentage ?? 10}%`)}</strong>
                <small>${escapeHtml(rollout.segmentId || 'default segment')}</small>
              </span>
              <span>
                <strong>${escapeHtml(plan.test?.gate?.verdict || 'blocked')}</strong>
                <small>${escapeHtml(plan.test?.suiteId || 'hdi-shadow-e2e')}</small>
              </span>
              <span>${renderReleaseStatusBadge(status)}</span>
              <span class="app-table-actions">
                <button class="secondary-button" type="button" data-release-open="${escapeHtml(plan.planId)}" ${state.releaseCenter.busy ? 'disabled' : ''}>详情</button>
                <button class="secondary-button" type="button" data-release-edit="${escapeHtml(plan.planId)}" ${state.releaseCenter.busy ? 'disabled' : ''}>编辑</button>
                ${renderReleaseDistributionButton(plan)}
              </span>
            </article>
          `;
        }).join('') || '<div class="empty-state">No release plans match the current filters.</div>'}
      </div>
    </section>
  `;
}

function renderReleaseStrategyFact(label, value, detail) {
  return `
    <article>
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(detail)}</small>
    </article>
  `;
}

function bindReleaseCenterControls(root) {
  if (!root) return;
  const releaseSearch = root.querySelector('[data-release-filter="search"]');
  if (releaseSearch) {
    releaseSearch.addEventListener('input', () => {
      const cursor = releaseSearch.selectionStart;
      releaseCenterFilters().search = releaseSearch.value;
      renderFoundationGrid(state.dashboard?.overview || {});
      requestAnimationFrame(() => {
        const nextSearch = foundationGrid.querySelector('[data-release-filter="search"]');
        nextSearch?.focus?.();
        if (typeof cursor === 'number') nextSearch?.setSelectionRange?.(cursor, cursor);
      });
    });
  }
  for (const control of root.querySelectorAll('select[data-release-filter]')) {
    control.addEventListener('change', () => {
      releaseCenterFilters()[control.dataset.releaseFilter] = control.value || 'all';
      renderFoundationGrid(state.dashboard?.overview || {});
    });
  }
  const refresh = root.querySelector('[data-release-refresh]');
  if (refresh) refresh.addEventListener('click', () => void refreshReleaseCenterPlans());
  const upload = root.querySelector('[data-release-upload]');
  if (upload) upload.addEventListener('click', () => openReleaseUploadDrawer());
  for (const button of root.querySelectorAll('[data-release-create]')) {
    button.addEventListener('click', () => openReleaseUploadDrawer(button.dataset.releaseCreate));
  }
  for (const row of root.querySelectorAll('[data-release-select]')) {
    row.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      openReleaseCenterDrawer(row.dataset.releaseSelect);
    });
    row.addEventListener('keydown', (event) => {
      if (event.target.closest('button')) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openReleaseCenterDrawer(row.dataset.releaseSelect);
    });
  }
  for (const button of root.querySelectorAll('[data-release-open]')) {
    button.addEventListener('click', () => openReleaseCenterDrawer(button.dataset.releaseOpen));
  }
  for (const button of root.querySelectorAll('[data-release-edit]')) {
    button.addEventListener('click', () => openReleaseMetadataEditor(button.dataset.releaseEdit));
  }
  bindReleaseDistributionButtons(root);
  for (const button of root.querySelectorAll('[data-release-evaluate]')) {
    button.addEventListener('click', () => void evaluateReleasePlanFromAdmin(button.dataset.releaseEvaluate));
  }
}

async function refreshReleaseCenterPlans() {
  if (state.releaseCenter.busy) return;
  state.releaseCenter.busy = true;
  state.releaseCenter.feedback = { kind: 'info', message: 'Refreshing release plans' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/release-management/plans');
    const plans = asArray(payload.plans);
    state.dashboard = {
      ...(state.dashboard || {}),
      latestReleasePlans: plans,
      overview: {
        ...(state.dashboard?.overview || {}),
        releaseManagementPlans: plans.length
      }
    };
    state.releaseCenter.feedback = { kind: 'success', message: `Loaded ${plans.length} release plans` };
  } catch (error) {
    state.releaseCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.releaseCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderInspector();
  }
}

async function evaluateReleasePlanFromAdmin(planId) {
  const plan = releasePlanById(planId);
  if (!plan || state.releaseCenter.busy) return;
  const decision = plan.components?.launcher?.updateAvailable ? plan.components.launcher : plan.components?.app;
  if (!decision) return;
  state.releaseCenter.busy = true;
  state.releaseCenter.feedback = { kind: 'info', message: `Evaluating ${decision.componentId}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/releases/policy/evaluate', {
      method: 'POST',
      body: {
        componentKind: decision.componentKind,
        componentId: decision.componentId,
        currentVersion: decision.currentVersion,
        targetVersion: decision.targetVersion,
        channel: plan.channel,
        installId: plan.installId,
        userId: plan.userId
      }
    });
    state.releaseCenter.feedback = {
      kind: 'success',
      message: `${payload.decision?.componentId || decision.componentId}: ${payload.decision?.updateMode || decision.updateMode}`
    };
    state.releaseCenter.drawer = { planId };
  } catch (error) {
    state.releaseCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.releaseCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderInspector();
  }
}

function openReleaseCenterDrawer(planId) {
  if (!planId || state.releaseCenter.busy) return;
  state.releaseCenter.drawer = { planId };
  state.releaseCenter.feedback = null;
  renderFoundationGrid(state.dashboard?.overview || {});
}

function openReleaseMetadataEditor(planId) {
  if (state.releaseCenter.busy) return;
  openReleaseCenterDrawer(planId);
  requestAnimationFrame(() => {
    if (state.releaseCenter.drawer?.planId !== planId) return;
    const form = userEditorDrawer?.querySelector('[data-release-edit-form]');
    form?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    form?.elements.releaseNotes?.focus({ preventScroll: true });
  });
}

function renderReleaseDistributionButton(plan) {
  const withdrawn = releasePlanIsWithdrawn(plan);
  return `<button class="secondary-button${withdrawn ? '' : ' danger-button'}" type="button" data-release-distribution="${escapeHtml(plan.planId)}" data-release-withdrawn="${withdrawn ? 'false' : 'true'}" ${state.releaseCenter.busy ? 'disabled' : ''}>${withdrawn ? '恢复分发' : '撤销分发'}</button>`;
}

function bindReleaseDistributionButtons(root) {
  for (const button of root.querySelectorAll('[data-release-distribution]')) {
    button.addEventListener('click', () => void setReleaseWithdrawalFromAdmin(
      button.dataset.releaseDistribution,
      button.dataset.releaseWithdrawn === 'true'
    ));
  }
}

function releaseWithdrawalConfirmation(plan, withdrawn) {
  const versions = [...new Set(releaseDecisionList(plan).map((item) => item.targetVersion).filter(Boolean))].join(' / ');
  const targets = plan.rollout?.audience || {};
  const audience = [
    asArray(targets.userIds).length ? `用户：${asArray(targets.userIds).join(', ')}` : '',
    asArray(targets.installIds).length ? `安装：${asArray(targets.installIds).join(', ')}` : ''
  ].filter(Boolean).join('；') || '全部用户按比例匹配';
  return `${withdrawn ? '撤销' : '恢复'}分发 ${plan.releaseId || plan.planId}？\n\n应用：${plan.productId || '-'}\n版本：${versions || '-'}\n范围：${plan.channel} / ${plan.rollout?.strategy || 'all'} ${plan.rollout?.percentage ?? 100}%\n${audience}\nGate：${plan.test?.gate?.verdict || 'blocked'}\n\n${withdrawn
    ? '撤销后，新的更新检查和版本列表不再提供此记录。已下载的安装包不会被删除；原发布信息和投放范围会保留。'
    : '恢复后，将按以上保留的投放范围和 Gate 状态重新提供此版本。'}`;
}

async function setReleaseWithdrawalFromAdmin(planId, withdrawn) {
  const plan = releasePlanById(planId);
  if (!plan || state.releaseCenter.busy || typeof withdrawn !== 'boolean' || releasePlanIsWithdrawn(plan) === withdrawn) return;
  if (!window.confirm(releaseWithdrawalConfirmation(plan, withdrawn))) return;
  const serverBase = normalizedServerBase();
  state.releaseCenter.busy = true;
  state.releaseCenter.feedback = { kind: 'info', message: `${withdrawn ? '正在撤销' : '正在恢复'} ${plan.releaseId}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson(`/internal/v1/release-management/plans/${encodeURIComponent(planId)}`, {
      method: 'PATCH',
      body: {
        withdrawn,
        updatedBy: 'desktop-admin',
        requestId: `desktop-release-${withdrawn ? 'withdraw' : 'restore'}-${Date.now()}`
      }
    });
    if (normalizedServerBase() !== serverBase) return;
    const updatedPlan = payload?.plan;
    const confirmed = updatedPlan?.planId === planId && (withdrawn
      ? releasePlanIsWithdrawn(updatedPlan)
      : Object.prototype.hasOwnProperty.call(updatedPlan, 'withdrawnAt') && updatedPlan.withdrawnAt === null);
    if (!confirmed) throw new Error('服务端未确认分发状态变更；请确认 Internal 已支持撤销功能，再刷新记录。');
    state.dashboard = {
      ...(state.dashboard || {}),
      latestReleasePlans: releaseCenterPlans().map((item) => item.planId === planId ? updatedPlan : item)
    };
    state.releaseCenter.feedback = { kind: 'success', message: `${plan.releaseId} ${withdrawn ? '已撤销分发' : '已恢复分发'}` };
  } catch (error) {
    if (normalizedServerBase() === serverBase) state.releaseCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.releaseCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderInspector();
  }
}

function openReleaseUploadDrawer(kind = 'installer') {
  const normalizedKind = kind === 'hot' ? 'hot' : kind === 'asar' ? 'asar' : 'installer';
  const productId = defaultReleaseUploadProductId();
  const currentVersion = productId ? releaseProductCurrentVersion(productId) : '';
  state.releaseCenter.drawer = {
    mode: 'upload',
    draft: {
      productId,
      kind: normalizedKind,
      platform: navigator.platform?.toLowerCase().includes('win') ? 'win32' : 'darwin',
      arch: navigator.platform?.toLowerCase().includes('win') ? 'x64' : 'universal',
      storage: 'oss',
      channel: 'stable',
      currentVersion,
      version: currentVersion ? nextPatchVersion(currentVersion) : '',
      e2eResult: 'passed',
      deliveryMode: 'prompt-download-restart'
    }
  };
  state.releaseCenter.feedback = null;
  renderFoundationGrid(state.dashboard?.overview || {});
}

function closeReleaseCenterDrawer() {
  state.releaseCenter.drawer = null;
  if (userEditorBackdrop) userEditorBackdrop.hidden = true;
  if (userEditorDrawer) {
    userEditorDrawer.hidden = true;
    userEditorDrawer.innerHTML = '';
  }
  renderFoundationGrid(state.dashboard?.overview || {});
}

function defaultReleaseUploadProductId() {
  return '';
}

function releaseStandaloneApps() {
  const byId = new Map();
  for (const app of orderedAppCenterApps()) {
    if (launcherModeForApp(app) !== 'standalone') continue;
    const productId = productNetworkIdForApp(app);
    byId.set(productId, {
      productId,
      appId: app.appId,
      displayName: app.displayName || launcherProductDisplayName(productId, launcherProductNetwork(productId)),
      version: app.version || '0.1.0',
      packageName: app.packageName || null
    });
  }
  for (const product of asArray(state.launcherProducts)) {
    if (product?.mode !== 'standalone' || !product.productId) continue;
    const existing = byId.get(product.productId) || {};
    byId.set(product.productId, {
      ...existing,
      productId: product.productId,
      displayName: existing.displayName || product.displayName || launcherProductDisplayName(product.productId, product),
      version: existing.version || '0.1.0'
    });
  }
  if (!byId.has(MX_H2I_PRODUCT_ID)) {
    byId.set(MX_H2I_PRODUCT_ID, {
      productId: MX_H2I_PRODUCT_ID,
      appId: MX_H2I_PRODUCT_ID,
      displayName: 'MX-H2I',
      version: '0.1.0',
      packageName: '@qpjoy/mx-h2i-demo'
    });
  }
  return [...byId.values()]
    .sort((left, right) => (left.productId === MX_H2I_PRODUCT_ID ? -1 : right.productId === MX_H2I_PRODUCT_ID ? 1 : 0)
      || String(left.displayName || left.productId).localeCompare(String(right.displayName || right.productId)));
}

function releaseProductCurrentVersion(productId) {
  const normalized = normalizeLauncherProductId(productId || MX_H2I_PRODUCT_ID);
  return releaseStandaloneApps().find((app) => app.productId === normalized)?.version || '0.1.0';
}

function nextPatchVersion(version) {
  const match = String(version || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!match) return version || '0.1.1';
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}${match[4] || ''}`;
}

function renderReleaseUploadProductOptions(selectedProductId) {
  const selected = cleanLauncherProductId(selectedProductId);
  const apps = releaseStandaloneApps();
  const selectedExists = apps.some((app) => app.productId === selected);
  const options = [
    ...(!selectedExists && selected ? [{ productId: selected, displayName: selected, version: releaseProductCurrentVersion(selected) }] : []),
    ...apps
  ].map((app) => {
    const label = [
      app.displayName || launcherProductDisplayName(app.productId, launcherProductNetwork(app.productId)),
      app.productId,
      app.packageName || 'packageName 未登记',
      app.version || '0.1.0'
    ].join(' · ');
    return `<option value="${escapeHtml(app.productId)}" ${app.productId === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  }).join('');
  return `<option value="" ${selected ? '' : 'selected'} disabled>请选择发布应用</option>${options}`;
}

function renderReleaseCenterDrawer() {
  if (!userEditorBackdrop || !userEditorDrawer) return;
  const drawer = state.releaseCenter.drawer;
  if (!drawer) {
    if (!state.userCenter.drawer) {
      userEditorBackdrop.hidden = true;
      userEditorDrawer.hidden = true;
      userEditorDrawer.innerHTML = '';
    }
    return;
  }
  if (drawer.mode === 'upload') {
    renderReleaseUploadDrawer();
    return;
  }
  const plan = releasePlanById(drawer.planId);
  if (!plan) {
    closeReleaseCenterDrawer();
    return;
  }
  const status = releasePlanStatus(plan);
  const artifacts = releasePlanArtifacts(plan);
  const withdrawn = releasePlanIsWithdrawn(plan);
  userEditorBackdrop.hidden = false;
  userEditorDrawer.hidden = false;
  userEditorDrawer.innerHTML = `
    <div class="app-editor-form release-drawer" data-release-drawer>
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">Release Center</span>
          <h2>${escapeHtml(plan.releaseId || plan.planId)}</h2>
          <p>${escapeHtml(`${plan.channel || 'shadow'} / ${releaseDeliveryLabel(plan)} / ${plan.test?.gate?.verdict || 'blocked'}`)}</p>
        </div>
        <button class="icon-button app-drawer-close" type="button" data-release-drawer-close aria-label="Close release drawer">×</button>
      </header>
      <div class="app-drawer-scroll">
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>01</span>
            <strong>Release state</strong>
          </div>
          <div class="release-drawer-summary">
            ${renderReleaseDrawerMetric('Status', releaseStatusLabel(status), withdrawn ? `${formatTime(plan.withdrawnAt)} · ${plan.withdrawnBy || '管理员'}` : status === 'registered' ? '基准与目标版本相同，不触发自动更新' : plan.decisions?.readyToPromote ? 'ready to promote' : 'waiting gate or approval')}
            ${renderReleaseDrawerMetric('Source', plan.activation?.checkSource || 'internal-postgres', 'client checks Internal')}
            ${renderReleaseDrawerMetric('Created', formatTime(plan.createdAt), plan.createdBy || 'release-admin')}
            ${renderReleaseDrawerMetric('Policy', plan.activation?.majorUpdateRequiresInstaller ? 'installer' : 'hot update', plan.activation?.connectionSafeMode ? 'connection-safe' : 'standard')}
          </div>
          ${withdrawn ? '<p class="release-distribution-note">此记录已撤销，新更新检查和版本列表不再提供它。编辑后仍保持撤销，需单独恢复分发；已下载的安装包不会被删除。</p>' : ''}
          ${releasePlanHasSameVersionArtifact(plan) ? '<p class="release-distribution-note">安装包已关联。发布基准与目标版本相同，此记录不触发自动更新；未撤销、门禁通过且面向全部用户时，可在版本列表中手动安装或重装。需要推送升级时，请创建目标版本高于发布基准的新发布。</p>' : ''}
          ${state.releaseCenter.feedback ? `<p class="profile-feedback" data-kind="${escapeHtml(state.releaseCenter.feedback.kind)}">${escapeHtml(state.releaseCenter.feedback.message)}</p>` : ''}
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>02</span>
            <strong>Artifacts</strong>
          </div>
          <div class="release-artifact-grid">
            ${artifacts.map((artifact) => `
              <article>
                <span>${escapeHtml(releaseArtifactSummary(artifact))}</span>
                <strong>${escapeHtml(artifact.fileName || artifact.componentId || '-')}</strong>
                <small>${escapeHtml(`${artifact.version || '-'} / ${artifact.activation || 'hot-auto'} / ${releaseArtifactSize(artifact.sizeBytes)}`)}</small>
                <code title="${escapeHtml(artifact.digest || '')}">${escapeHtml(artifact.digest || artifact.source || 'Internal release record')}</code>
                ${artifact.url ? `<a class="secondary-button" href="${escapeHtml(artifact.url)}" target="_blank" rel="noreferrer">View / download package</a>` : '<small>No package URL recorded</small>'}
              </article>
            `).join('') || '<div class="empty-state">No artifact has been attached to this plan yet.</div>'}
          </div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>03</span>
            <strong>Rollout and gate</strong>
          </div>
          <div class="release-rollout-grid">
            ${renderReleaseDrawerMetric('Target', releasePlanTargetLabel(plan), releasePlanTargetDetail(plan))}
            ${renderReleaseDrawerMetric('Strategy', `${plan.rollout?.strategy || 'gray'} ${plan.rollout?.percentage ?? 10}%`, plan.rollout?.segmentId || 'default segment')}
            ${renderReleaseDrawerMetric('Rings', asArray(plan.rollout?.rings).join(' / ') || 'internal-dogfood / canary / stable', 'future gray rollout')}
            ${renderReleaseDrawerMetric('E2E', plan.test?.gate?.verdict || 'blocked', plan.test?.gate?.reason || plan.test?.suiteId || 'release gate')}
            ${renderReleaseDrawerMetric('Metric gate', plan.rollout?.canaryMetricGate || 'release.e2e.passed', 'auto promote guard')}
          </div>
          ${plan.releaseNotes ? `
            <div class="release-notes-view">
              <span>Release notes</span>
              <pre>${escapeHtml(plan.releaseNotes)}</pre>
            </div>
          ` : ''}
        </section>
        <form id="release-edit-form" class="app-drawer-section" data-release-edit-form data-release-plan-id="${escapeHtml(plan.planId)}">
          <div class="app-section-title">
            <span>04</span>
            <strong>Edit release metadata</strong>
          </div>
          <p class="release-distribution-note">可修改说明、通道和投放范围。安装包、摘要与目标版本固定；更换安装包请上传新版本并创建新发布。${withdrawn ? '保存这些修改不会恢复分发。' : ''}</p>
          <div class="release-upload-grid">
            <label>
              <span>Channel</span>
              <select name="channel">
                ${['stable', 'canary', 'internal', 'shadow'].map((channel) => `<option value="${channel}" ${plan.channel === channel ? 'selected' : ''}>${channel}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Apply behavior</span>
              <select name="deliveryMode">
                <option value="prompt-download-restart" ${!plan.deliveryMode || plan.deliveryMode === 'prompt-download-restart' ? 'selected' : ''}>提示用户，立即下载/重启</option>
                <option value="manual-download" ${plan.deliveryMode === 'manual-download' ? 'selected' : ''}>手动下载</option>
                ${!plan.activation?.majorUpdateRequiresInstaller ? `<option value="silent-download-next-start" ${plan.deliveryMode === 'silent-download-next-start' ? 'selected' : ''}>静默下载，下次启动生效</option>` : ''}
              </select>
            </label>
            <label>
              <span>Rollout strategy</span>
              <select name="rolloutStrategy">
                ${['all', 'gray', 'manual-ring'].map((strategy) => `<option value="${strategy}" ${plan.rollout?.strategy === strategy ? 'selected' : ''}>${strategy}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Rollout percentage</span>
              <input name="rolloutPercentage" type="number" min="0" max="100" step="1" value="${escapeHtml(String(plan.rollout?.percentage ?? 100))}" />
            </label>
            <label>
              <span>Target users</span>
              <input name="targetUserIds" value="${escapeHtml(asArray(plan.rollout?.audience?.userIds).join(', '))}" placeholder="userId, userId" />
            </label>
            <label>
              <span>Target installs</span>
              <input name="targetInstallIds" value="${escapeHtml(asArray(plan.rollout?.audience?.installIds).join(', '))}" placeholder="installId, installId" />
            </label>
            <label>
              <span>Rings</span>
              <input name="rolloutRings" value="${escapeHtml(asArray(plan.rollout?.rings).join(', '))}" />
            </label>
            <label>
              <span>Feature keys</span>
              <input name="featureKeys" value="${escapeHtml(asArray(plan.rollout?.featureKeys).join(', '))}" />
            </label>
          </div>
          <label class="release-notes-field">
            <span>Release notes</span>
            <textarea name="releaseNotes" rows="5" placeholder="Markdown release notes">${escapeHtml(plan.releaseNotes || '')}</textarea>
          </label>
        </form>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>05</span>
            <strong>Client behavior</strong>
          </div>
          <div class="foundation-table release-client-table">
            ${renderReleaseClientRow('Check update', 'Internal Release Center', 'Postgres plan + policy decision; npm is synced input, not client truth.')}
            ${renderReleaseClientRow('Hot update', plan.activation?.hotUpdateAuto ? 'automatic' : 'manual', 'Stage, verify digest/signature, swap bundle/config, toast user, report status.')}
            ${renderReleaseClientRow('Major update', plan.activation?.majorUpdateRequiresInstaller ? 'manual installer' : 'not required', 'Download signed DMG/EXE, user confirms, install, then app restarts.')}
            ${renderReleaseClientRow('Connection safety', plan.activation?.connectionSafeMode ? 'enabled' : 'standard', 'Do not restart WireGuard/PAC/DNS while a connect flow is active.')}
          </div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>06</span>
            <strong>Next actions</strong>
          </div>
          <div class="release-next-actions">
            ${asArray(plan.decisions?.nextActions).map((action) => `<span>${escapeHtml(action)}</span>`).join('') || '<span>no pending action</span>'}
          </div>
        </section>
      </div>
      <footer class="app-drawer-actions">
        ${plan.test?.gate?.verdict !== 'passed' ? `<button class="secondary-button" type="button" data-release-complete-gate="${escapeHtml(plan.planId)}" ${state.releaseCenter.busy ? 'disabled' : ''}>Complete gate</button>` : ''}
        ${renderReleaseDistributionButton(plan)}
        <button class="secondary-button" type="submit" form="release-edit-form" ${state.releaseCenter.busy ? 'disabled' : ''}>Save release</button>
        <button class="secondary-button" type="button" data-release-evaluate="${escapeHtml(plan.planId)}" ${state.releaseCenter.busy ? 'disabled' : ''}>Evaluate policy</button>
        <button class="primary-button" type="button" data-release-drawer-close>Done</button>
      </footer>
    </div>
  `;
  bindReleaseDrawerControls();
}

function renderReleaseUploadDrawer() {
  if (!userEditorBackdrop || !userEditorDrawer) return;
  const draft = state.releaseCenter.drawer?.draft || {};
  const productOptions = renderReleaseUploadProductOptions(draft.productId || defaultReleaseUploadProductId());
  userEditorBackdrop.hidden = false;
  userEditorDrawer.hidden = false;
  userEditorDrawer.innerHTML = `
    <form class="app-editor-form release-drawer release-upload-form" data-release-upload-form>
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">Release Center</span>
          <h2>Upload Launcher Version</h2>
          <p>按应用、系统和 CPU 架构上传 ASAR、DMG、PKG、EXE 或 MSI，默认由 Internal 直传 OSS。</p>
        </div>
        <button class="icon-button app-drawer-close" type="button" data-release-drawer-close aria-label="Close release drawer">×</button>
      </header>
      <div class="app-drawer-scroll">
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>01</span>
            <strong>Artifact</strong>
          </div>
          <div class="release-upload-grid">
            <label>
              <span>Product</span>
              <select name="productId" required>
                ${productOptions}
              </select>
            </label>
            <label>
              <span>File</span>
              <input name="artifactFile" type="file" required />
            </label>
            <label>
              <span>Type</span>
              <select name="kind">
                <option value="installer" ${draft.kind === 'installer' ? 'selected' : ''}>Full installer</option>
                <option value="asar" ${draft.kind === 'asar' ? 'selected' : ''}>Application ASAR</option>
                <option value="hot" ${draft.kind === 'hot' ? 'selected' : ''}>Renderer hot bundle</option>
              </select>
            </label>
            <label>
              <span>Architecture</span>
              <select name="arch">
                ${[
                  ['x64', 'x64 / Intel'],
                  ['arm64', 'ARM64 / Apple Silicon'],
                  ['ia32', 'Windows x86'],
                  ['universal', 'Universal']
                ].map(([value, label]) => `<option value="${value}" ${draft.arch === value ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Platform</span>
              <select name="platform">
                ${[
                  ['darwin', 'macOS'],
                  ['win32', 'Windows'],
                  ['linux', 'Linux']
                ].map(([value, label]) => `<option value="${value}" ${draft.platform === value ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Storage</span>
              <select name="storage">
                <option value="oss" ${draft.storage === 'oss' ? 'selected' : ''}>OSS direct</option>
                <option value="server" ${draft.storage === 'server' ? 'selected' : ''}>Internal server</option>
                <option value="auto" ${draft.storage === 'auto' ? 'selected' : ''}>Auto</option>
              </select>
            </label>
          </div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>02</span>
            <strong>Release Plan</strong>
          </div>
          <div class="release-upload-grid">
            <label>
              <span>Version</span>
              <input name="version" value="${escapeHtml(draft.version || '2.0.3')}" autocomplete="off" required />
            </label>
            <label>
              <span>Current · 发布基准版本</span>
              <input name="currentVersion" value="${escapeHtml(draft.currentVersion || '2.0.1')}" autocomplete="off" required />
              <small>用于创建发布策略，不代表每台客户端的当前版本。基准与目标相同可登记安装包，但此记录不触发自动更新。</small>
            </label>
            <label>
              <span>Channel</span>
              <select name="channel">
                ${['stable', 'canary', 'internal', 'shadow'].map((channel) => `<option value="${channel}" ${draft.channel === channel ? 'selected' : ''}>${channel}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Gate</span>
              <select name="e2eResult">
                ${['running', 'passed', 'blocked', 'failed'].map((result) => `<option value="${result}" ${draft.e2eResult === result ? 'selected' : ''}>${result}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Apply behavior</span>
              <select name="deliveryMode">
                <option value="prompt-download-restart" ${draft.deliveryMode !== 'silent-download-next-start' ? 'selected' : ''}>提示用户，立即下载/重启</option>
                <option value="silent-download-next-start" ${draft.deliveryMode === 'silent-download-next-start' ? 'selected' : ''}>静默下载，下次启动生效</option>
              </select>
            </label>
            <label>
              <span>Rollout strategy</span>
              <select name="rolloutStrategy">
                ${['all', 'gray', 'manual-ring'].map((strategy) => `<option value="${strategy}" ${(draft.rolloutStrategy || (draft.kind === 'installer' ? 'all' : 'gray')) === strategy ? 'selected' : ''}>${strategy}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Rollout percentage</span>
              <input name="rolloutPercentage" type="number" min="0" max="100" step="1" value="${escapeHtml(String(draft.rolloutPercentage ?? (draft.kind === 'installer' ? 100 : 10)))}" />
            </label>
          </div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>03</span>
            <strong>目标与发布说明</strong>
          </div>
          <div class="release-upload-grid">
            <label>
              <span>目标用户</span>
              <input name="targetUserIds" value="${escapeHtml(draft.targetUserIds || '')}" autocomplete="off" placeholder="留空 = 全部用户；userId 逗号分隔，可只填 1 个" />
            </label>
            <label>
              <span>目标安装（高级）</span>
              <input name="targetInstallIds" value="${escapeHtml(draft.targetInstallIds || '')}" autocomplete="off" placeholder="installId 逗号分隔；命中后优先于灰度百分比" />
            </label>
            <label>
              <span>功能开关（高级）</span>
              <input name="featureKeys" value="${escapeHtml(draft.featureKeys || '')}" autocomplete="off" placeholder="feature key 逗号分隔" />
            </label>
          </div>
          <label class="release-notes-field">
            <span>Release notes</span>
            <textarea name="releaseNotes" rows="4" placeholder="更新说明（Markdown），客户端更新弹窗原文展示">${escapeHtml(draft.releaseNotes || '')}</textarea>
          </label>
        </section>
        <section class="app-drawer-section">
          <div class="release-strategy-strip">
            ${renderReleaseStrategyFact('Default storage', 'OSS direct', 'requires server-side MX_RELEASE_OSS_* secrets')}
            ${renderReleaseStrategyFact('Fallback', 'Internal server', 'stores under artifacts/release-center')}
            ${renderReleaseStrategyFact('Client source', 'Release Center', 'each product only receives its matching OS/architecture')}
            ${renderReleaseStrategyFact('Safety', 'digest + size', 'client verifies before open/stage')}
          </div>
        </section>
      </div>
      <footer class="app-drawer-actions">
        <button class="secondary-button" type="button" data-release-drawer-close>Cancel</button>
        <button class="primary-button" type="submit" ${state.releaseCenter.busy ? 'disabled' : ''}>Upload and create</button>
      </footer>
    </form>
  `;
  bindReleaseDrawerControls();
}

function releasePlanTargetLabel(plan) {
  const audience = plan.rollout?.audience || {};
  const users = asArray(audience.userIds);
  const installs = asArray(audience.installIds);
  if (!users.length && !installs.length) return '全部用户';
  const parts = [];
  if (users.length) parts.push(`${users.length} 个用户`);
  if (installs.length) parts.push(`${installs.length} 个安装`);
  return `指定：${parts.join(' + ')}`;
}

function releasePlanTargetDetail(plan) {
  const audience = plan.rollout?.audience || {};
  const ids = [...asArray(audience.userIds), ...asArray(audience.installIds)];
  if (!ids.length) return '按 percentage/ring 灰度';
  return ids.slice(0, 3).join(', ') + (ids.length > 3 ? ` 等 ${ids.length} 个` : '');
}

function renderReleaseDrawerMetric(label, value, detail) {
  return `
    <article>
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value || '-')}</strong>
      <small>${escapeHtml(detail || '')}</small>
    </article>
  `;
}

function renderReleaseClientRow(boundary, behavior, detail) {
  return `
    <article class="foundation-table-row">
      <strong>${escapeHtml(boundary)}</strong>
      <span>${escapeHtml(behavior)}</span>
      <small>${escapeHtml(detail)}</small>
    </article>
  `;
}

function bindReleaseDrawerControls() {
  if (!userEditorDrawer || userEditorDrawer.hidden) return;
  for (const close of userEditorDrawer.querySelectorAll('[data-release-drawer-close]')) {
    close.addEventListener('click', () => closeReleaseCenterDrawer());
  }
  const uploadForm = userEditorDrawer.querySelector('[data-release-upload-form]');
  if (uploadForm) {
    uploadForm.elements.productId?.addEventListener('change', () => {
      uploadForm.elements.productId.dataset.userEdited = 'true';
      uploadForm.elements.productId.setCustomValidity('');
      const currentVersion = releaseProductCurrentVersion(uploadForm.elements.productId?.value);
      if (uploadForm.elements.currentVersion) uploadForm.elements.currentVersion.value = currentVersion;
      if (uploadForm.elements.version && !uploadForm.elements.version.dataset.userEdited) {
        uploadForm.elements.version.value = nextPatchVersion(currentVersion);
      }
    });
    uploadForm.elements.version?.addEventListener('input', () => {
      uploadForm.elements.version.dataset.userEdited = 'true';
    });
    uploadForm.elements.artifactFile?.addEventListener('change', () => {
      const file = uploadForm.elements.artifactFile?.files?.[0] || null;
      void hydrateReleaseUploadFormFromFile(uploadForm, file);
    });
    uploadForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void uploadReleaseArtifactFromAdmin(uploadForm);
    });
  }
  const editForm = userEditorDrawer.querySelector('[data-release-edit-form]');
  if (editForm) {
    if (state.releaseCenter.busy) {
      for (const control of editForm.querySelectorAll('input, select, textarea')) control.disabled = true;
    }
    editForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void updateReleasePlanFromAdmin(editForm);
    });
  }
  for (const button of userEditorDrawer.querySelectorAll('[data-release-evaluate]')) {
    button.addEventListener('click', () => void evaluateReleasePlanFromAdmin(button.dataset.releaseEvaluate));
  }
  for (const button of userEditorDrawer.querySelectorAll('[data-release-complete-gate]')) {
    button.addEventListener('click', () => void completeReleaseGateFromAdmin(button.dataset.releaseCompleteGate));
  }
  bindReleaseDistributionButtons(userEditorDrawer);
}

async function updateReleasePlanFromAdmin(form) {
  const planId = form.dataset.releasePlanId;
  const plan = releasePlanById(planId);
  if (!plan || state.releaseCenter.busy) return;
  const serverBase = normalizedServerBase();
  const percentage = Number(form.elements.rolloutPercentage?.value);
  const deliveryMode = form.elements.deliveryMode?.value || plan.deliveryMode || 'prompt-download-restart';
  const body = {
    channel: form.elements.channel?.value || plan.channel,
    deliveryMode,
    rolloutStrategy: form.elements.rolloutStrategy?.value || plan.rollout?.strategy || 'all',
    rolloutPercentage: Number.isFinite(percentage) ? percentage : plan.rollout?.percentage,
    rolloutRings: commaList(form.elements.rolloutRings?.value),
    featureKeys: commaList(form.elements.featureKeys?.value),
    targetUserIds: commaList(form.elements.targetUserIds?.value),
    targetInstallIds: commaList(form.elements.targetInstallIds?.value),
    releaseNotes: form.elements.releaseNotes?.value?.trim() || null,
    updatedBy: 'desktop-admin',
    requestId: `desktop-release-edit-${Date.now()}`
  };
  state.releaseCenter.busy = true;
  state.releaseCenter.feedback = { kind: 'info', message: `Saving ${plan.releaseId}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  renderReleaseCenterDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/release-management/plans/${encodeURIComponent(planId)}`, {
      method: 'PATCH',
      body
    });
    if (normalizedServerBase() !== serverBase) return;
    const updatedPlan = payload?.plan;
    if (updatedPlan?.planId !== planId || releasePlanIsWithdrawn(updatedPlan) !== releasePlanIsWithdrawn(plan)) {
      throw new Error('服务端返回的发布记录或撤销状态已变化；请刷新后再编辑。');
    }
    const plans = [updatedPlan, ...releaseCenterPlans().filter((item) => item.planId !== updatedPlan.planId)];
    state.dashboard = { ...(state.dashboard || {}), latestReleasePlans: plans };
    state.releaseCenter.feedback = { kind: 'success', message: `${updatedPlan.releaseId} saved${releasePlanIsWithdrawn(updatedPlan) ? ' · 仍为已撤销' : ''}` };
  } catch (error) {
    if (normalizedServerBase() === serverBase) state.releaseCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.releaseCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderInspector();
  }
}

async function completeReleaseGateFromAdmin(planId) {
  const plan = releasePlanById(planId);
  if (!plan || state.releaseCenter.busy) return;
  state.releaseCenter.busy = true;
  state.releaseCenter.feedback = { kind: 'info', message: `Completing gate for ${plan.releaseId}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  renderReleaseCenterDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/release-management/plans/${encodeURIComponent(planId)}/gate`, {
      method: 'POST',
      body: {
        status: 'passed',
        message: 'release gate manually completed from admin',
        requestedBy: 'desktop-admin',
        requestId: `desktop-release-gate-${Date.now()}`,
        evidence: {
          source: 'admin-release-center',
          releaseId: plan.releaseId
        }
      }
    });
    const updatedPlan = payload.plan;
    const plans = [updatedPlan, ...releaseCenterPlans().filter((item) => item.planId !== updatedPlan.planId)];
    state.dashboard = {
      ...(state.dashboard || {}),
      latestReleasePlans: plans,
      overview: {
        ...(state.dashboard?.overview || {}),
        releaseManagementPlans: Math.max(plans.length, state.dashboard?.overview?.releaseManagementPlans || 0)
      }
    };
    state.releaseCenter.drawer = { planId: updatedPlan.planId };
    state.releaseCenter.feedback = { kind: 'success', message: `${updatedPlan.releaseId} gate passed` };
  } catch (error) {
    state.releaseCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.releaseCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderInspector();
  }
}

async function hydrateReleaseUploadFormFromFile(form, file) {
  if (!file) return;
  let hints = releaseArtifactHintsFromFileName(file.name);
  if (/\.json$/i.test(file.name)) {
    try {
      const manifest = JSON.parse(await file.text());
      hints = { ...hints, ...releaseArtifactHintsFromManifest(manifest) };
    } catch {
      // File-name inference is still useful; submit will surface any real error.
    }
  }
  applyReleaseUploadHints(form, hints);
}

function releaseArtifactHintsFromManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') return {};
  const kind = manifest.kind === 'app-asar'
    ? 'asar'
    : manifest.kind === 'renderer-ui'
      ? 'hot'
      : manifest.kind === 'app-installer'
        ? 'installer'
        : null;
  return {
    productId: cleanLauncherProductId(manifest.productId || manifest.componentId || '') || null,
    version: cleanReleaseVersion(manifest.version),
    platform: cleanReleasePlatform(manifest.platform),
    arch: cleanReleaseArch(manifest.arch),
    kind
  };
}

function releaseArtifactHintsFromFileName(fileName) {
  const name = String(fileName || '');
  const lower = name.toLowerCase();
  const version = releaseVersionFromFileName(name);
  const knownProduct = releaseStandaloneApps().find((app) => {
    const candidates = [
      app.productId,
      app.displayName,
      app.packageName?.split('/').pop()?.replace(/-demo$/, '')
    ].filter(Boolean).map((item) => String(item).toLowerCase().replace(/[^a-z0-9]+/g, ''));
    const compactName = lower.replace(/[^a-z0-9]+/g, '');
    return candidates.some((candidate) => candidate && compactName.includes(candidate));
  });
  return {
    productId: knownProduct?.productId || null,
    version,
    platform: /\b(darwin|macos|mac)\b/i.test(name) ? 'darwin' : /\b(win32|windows|win)\b/i.test(name) ? 'win32' : /\blinux\b/i.test(name) ? 'linux' : null,
    arch: /\buniversal\b/i.test(name) ? 'universal' : /\barm64\b/i.test(name) ? 'arm64' : /\bx64\b/i.test(name) ? 'x64' : /\bia32\b/i.test(name) ? 'ia32' : null,
    kind: /\.asar$/i.test(name) ? 'asar' : /\.(dmg|pkg|exe|msi)$/i.test(name) ? 'installer' : /renderer|hot/i.test(name) ? 'hot' : null
  };
}

function releaseVersionFromFileName(fileName) {
  const base = String(fileName || '')
    .trim()
    .replace(/\.(asar|dmg|pkg|exe|msi|zip|json)$/i, '');
  const tokens = base.split(/[-_ ]+/).filter(Boolean);
  for (const token of tokens) {
    const normalized = token.replace(/^v/i, '');
    if (/^\d+\.\d+\.\d+(?:\+[0-9A-Za-z.-]+)?$/.test(normalized)) return normalized;
  }
  const match = base.match(/(?:^|[^0-9])v?(\d+\.\d+\.\d+)(?=[^0-9]|$)/);
  return cleanReleaseVersion(match?.[1]);
}

function applyReleaseUploadHints(form, hints) {
  const productId = cleanLauncherProductId(hints.productId);
  const productInput = form.elements.productId;
  if (productId && productInput && (!productInput.dataset.userEdited || !productInput.value)) {
    productInput.value = productId;
    productInput.setCustomValidity('');
    const currentVersion = releaseProductCurrentVersion(productId);
    if (form.elements.currentVersion) form.elements.currentVersion.value = currentVersion;
  }
  if (hints.kind && form.elements.kind) form.elements.kind.value = hints.kind;
  if (hints.platform && form.elements.platform) form.elements.platform.value = hints.platform;
  if (hints.arch && form.elements.arch) form.elements.arch.value = hints.arch;
  if (hints.version && form.elements.version && !form.elements.version.dataset.userEdited) {
    form.elements.version.value = hints.version;
  }
}

function cleanReleaseVersion(value) {
  const text = String(value || '').trim();
  return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(text) ? text : null;
}

function cleanReleasePlatform(value) {
  if (value === 'darwin' || value === 'win32' || value === 'linux') return value;
  return null;
}

function cleanReleaseArch(value) {
  if (value === 'x64' || value === 'arm64' || value === 'ia32' || value === 'universal') return value;
  return null;
}

async function uploadReleaseArtifactFromAdmin(form) {
  if (state.releaseCenter.busy) return;
  const file = form.elements.artifactFile?.files?.[0] || null;
  if (!file) {
    state.releaseCenter.feedback = { kind: 'error', message: 'Select a release artifact file first' };
    renderFoundationGrid(state.dashboard?.overview || {});
    renderReleaseCenterDrawer();
    return;
  }
  const productError = releaseUploadProductError(form, file);
  if (productError) {
    form.elements.productId?.setCustomValidity(productError);
    form.elements.productId?.reportValidity();
    return;
  }
  form.elements.productId?.setCustomValidity('');
  const input = releaseUploadInputFromForm(form, file);
  state.releaseCenter.drawer = {
    ...state.releaseCenter.drawer,
    draft: {
      ...(state.releaseCenter.drawer?.draft || {}),
      ...input
    }
  };
  state.releaseCenter.busy = true;
  state.releaseCenter.feedback = { kind: 'info', message: `Uploading ${file.name} to ${input.storage}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  renderReleaseCenterDrawer();
  try {
    const artifactPayload = await uploadReleaseArtifactFile(input, file);
    const artifact = artifactPayload.artifact || {};
    const planPayload = await fetchJson('/internal/v1/release-management/plans', {
      method: 'POST',
      body: releasePlanBodyFromUpload(input, artifact)
    });
    const plan = planPayload.plan;
    const currentPlans = releaseCenterPlans().filter((item) => item.planId !== plan.planId);
    const plans = [plan, ...currentPlans];
    state.dashboard = {
      ...(state.dashboard || {}),
      latestReleasePlans: plans,
      overview: {
        ...(state.dashboard?.overview || {}),
        releaseManagementPlans: Math.max(plans.length, state.dashboard?.overview?.releaseManagementPlans || 0)
      }
    };
    state.releaseCenter.drawer = { planId: plan.planId };
    if (!releasePlanIncludesUploadedArtifact(plan, input, artifact)) {
      state.releaseCenter.feedback = {
        kind: 'error',
        message: '文件已上传，但发布记录未关联制品，请更新 Internal 后重新创建。此记录已保留，可查看或撤销。'
      };
      return;
    }
    state.releaseCenter.feedback = {
      kind: 'success',
      message: `Uploaded ${artifact.storage || input.storage} artifact and created ${plan.releaseId}${releasePlanHasSameVersionArtifact(plan) ? ' · 同版本已登记，不触发自动更新' : ''}`
    };
  } catch (error) {
    state.releaseCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.releaseCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
    renderInspector();
  }
}

function releasePlanIncludesUploadedArtifact(plan, input, uploadedArtifact) {
  const url = absoluteReleaseArtifactUrl(uploadedArtifact.url || uploadedArtifact.downloadPath);
  const digest = uploadedArtifact.digest?.trim();
  if (!url || !digest) return false;
  return asArray(plan?.artifacts).some((artifact) => artifact.kind === input.artifactKind
    && artifact.version === input.version
    && artifact.digest?.trim() === digest
    && absoluteReleaseArtifactUrl(artifact.url) === url);
}

function releaseUploadProductError(form, file) {
  const selectedProductId = cleanLauncherProductId(form.elements.productId?.value);
  if (!selectedProductId) return '请选择本次发版所属的应用';
  const inferredProductId = cleanLauncherProductId(releaseArtifactHintsFromFileName(file?.name).productId);
  if (inferredProductId && inferredProductId !== selectedProductId) {
    return `文件名识别为 ${inferredProductId}，但 Product 选择了 ${selectedProductId}；请确认应用后再上传`;
  }
  return '';
}

function releaseUploadInputFromForm(form, file) {
  const productId = cleanLauncherProductId(form.elements.productId?.value);
  if (!productId) throw new Error('Release productId is required');
  const rawKind = form.elements.kind?.value;
  const kind = rawKind === 'hot' ? 'hot' : rawKind === 'asar' ? 'asar' : 'installer';
  const platform = form.elements.platform?.value || 'darwin';
  const arch = form.elements.arch?.value || 'x64';
  const currentVersion = form.elements.currentVersion?.value?.trim() || releaseProductCurrentVersion(productId);
  const version = form.elements.version?.value?.trim() || nextPatchVersion(currentVersion);
  const channel = form.elements.channel?.value || 'stable';
  const storage = form.elements.storage?.value || 'oss';
  const e2eResult = form.elements.e2eResult?.value || 'running';
  const deliveryMode = kind === 'asar' && form.elements.deliveryMode?.value === 'silent-download-next-start'
    ? 'silent-download-next-start'
    : 'prompt-download-restart';
  const fallbackRolloutStrategy = kind === 'installer' ? 'all' : 'gray';
  const rolloutStrategy = ['all', 'gray', 'manual-ring'].includes(form.elements.rolloutStrategy?.value)
    ? form.elements.rolloutStrategy.value
    : fallbackRolloutStrategy;
  const rolloutPercentageValue = Number(form.elements.rolloutPercentage?.value);
  const rolloutPercentage = Number.isFinite(rolloutPercentageValue)
    ? Math.max(0, Math.min(100, rolloutPercentageValue))
    : rolloutStrategy === 'all' ? 100 : 10;
  const targetUserIds = commaList(form.elements.targetUserIds?.value);
  const targetInstallIds = commaList(form.elements.targetInstallIds?.value);
  const featureKeys = commaList(form.elements.featureKeys?.value);
  const releaseNotes = form.elements.releaseNotes?.value?.trim() || null;
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = String(Date.now()).slice(-6);
  const releaseId = kind === 'hot'
    ? `${productId}-renderer-${version}-${stamp}-${suffix}`
    : `${productId}-${kind}-${platform}-${arch}-${version}-${stamp}-${suffix}`;
  return {
    productId,
    fileName: file.name,
    contentType: file.type || 'application/octet-stream',
    kind,
    artifactKind: kind === 'hot' ? 'renderer-ui' : kind === 'asar' ? 'app-asar' : 'app-installer',
    componentId: kind === 'hot' ? `${productId}-renderer` : productId,
    releaseId,
    platform: platform === 'all' ? null : platform,
    arch: arch === 'all' ? null : arch,
    version,
    currentVersion,
    channel,
    storage,
    e2eResult,
    deliveryMode,
    rolloutStrategy,
    rolloutPercentage,
    targetUserIds,
    targetInstallIds,
    featureKeys,
    releaseNotes
  };
}

function commaList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

async function uploadReleaseArtifactFile(input, file) {
  requireManagementLogin();
  const params = new URLSearchParams({
    releaseId: input.releaseId,
    productId: input.productId,
    channel: input.channel,
    kind: input.artifactKind,
    version: input.version,
    componentId: input.componentId,
    fileName: input.fileName,
    storage: input.storage
  });
  if (input.platform) params.set('platform', input.platform);
  if (input.arch) params.set('arch', input.arch);
  const requestUrl = new URL(`${normalizedServerBase()}/internal/v1/release-artifacts?${params}`);
  const opsToken = opsTokenForRequest(requestUrl, 'POST');
  const headers = { 'content-type': input.contentType, ...(opsToken ? { 'x-mx-ops-token': opsToken } : {}) };
  const usesPersonalSession = await adminSession.prepare(requestUrl, headers, hasAdminOpsToken(requestUrl));
  const response = await fetch(requestUrl.href, {
    method: 'POST',
    headers,
    body: file,
    redirect: opsToken || usesPersonalSession ? 'error' : 'follow'
  });
  const text = await response.text();
  const contentType = response.headers.get('content-type')?.split(';')[0] || 'unknown content-type';
  const responseInfo = `HTTP ${response.status} (${contentType})`;
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    // Gateways may return HTML (413/504) or plain text (502). Keep the HTTP
    // failure visible instead of replacing it with a JSON parsing error.
  }
  if (!response.ok) {
    if (usesPersonalSession) await adminSession.rejected(payload);
    const serverMessage = typeof payload?.message === 'string' ? payload.message : '';
    const hint = response.status === 413
      ? '文件超过上传入口大小限制；请检查公网和 Internal 网关的 release-artifacts 限制。'
      : [408, 502, 504].includes(response.status)
        ? '上传链路超时或上游不可用；请检查上传专用代理超时及 Internal 到 OSS 的连接。'
        : '';
    throw Object.assign(new Error(`Release artifact upload failed ${responseInfo}${serverMessage || hint ? `: ${serverMessage || hint}` : ''}`), {
      status: response.status,
      code: payload?.code
    });
  }
  if (!payload?.artifact || typeof payload.artifact !== 'object' || Array.isArray(payload.artifact)) {
    throw new Error(`Release artifact upload returned ${responseInfo} without valid artifact JSON; check the upload API route.`);
  }
  return payload;
}

function releasePlanBodyFromUpload(input, artifact) {
  const artifactUrl = absoluteReleaseArtifactUrl(artifact.url || artifact.downloadPath);
  if (input.kind === 'asar') {
    return {
      releaseId: input.releaseId,
      channel: input.channel,
      productId: input.productId,
      appId: input.productId,
      launcherComponentId: input.productId,
      launcherUpdatePolicy: 'app-asar',
      launcherCurrentVersion: input.currentVersion,
      launcherTargetVersion: input.version,
      appUpdatePolicy: 'app-managed',
      appCurrentVersion: input.currentVersion,
      appTargetVersion: input.version,
      artifactKind: 'app-asar',
      artifactVersion: input.version,
      artifactUrl,
      artifactDigest: artifact.digest,
      artifactSizeBytes: artifact.sizeBytes,
      artifactPlatform: input.platform,
      artifactArch: input.arch,
      artifactFileName: artifact.fileName || input.fileName,
      activationMode: 'restart-auto',
      deliveryMode: input.deliveryMode,
      rolloutStrategy: input.rolloutStrategy,
      rolloutPercentage: input.rolloutPercentage,
      rolloutRings: ['internal-dogfood', 'canary', 'stable'],
      targetUserIds: input.targetUserIds,
      targetInstallIds: input.targetInstallIds,
      featureKeys: input.featureKeys?.length ? input.featureKeys : [`${input.productId}.release.app-asar`],
      releaseNotes: input.releaseNotes,
      suiteId: `${input.productId}-asar-release`,
      topology: `${input.productId}-asar-release`,
      sites: ['internal-main', 'domestic-main'],
      e2eResult: input.e2eResult,
      createdBy: 'desktop-admin',
      requestId: `desktop-release-upload-${Date.now()}`
    };
  }
  return input.kind === 'installer'
    ? {
        releaseId: input.releaseId,
        channel: input.channel,
        productId: input.productId,
        appId: input.productId,
        launcherComponentId: input.productId,
        launcherUpdatePolicy: 'app-installer',
        launcherCurrentVersion: input.currentVersion,
        launcherTargetVersion: input.version,
        appUpdatePolicy: 'app-managed',
        appCurrentVersion: input.currentVersion,
        appTargetVersion: input.version,
        artifactKind: 'app-installer',
        artifactVersion: input.version,
        artifactUrl,
        artifactDigest: artifact.digest,
        artifactSizeBytes: artifact.sizeBytes,
        artifactPlatform: input.platform,
        artifactArch: input.arch,
        artifactFileName: artifact.fileName || input.fileName,
        activationMode: 'installer-manual',
        deliveryMode: 'prompt-download-restart',
        rolloutStrategy: input.rolloutStrategy,
        rolloutPercentage: input.rolloutPercentage,
        rolloutRings: ['internal-dogfood', 'stable'],
        targetUserIds: input.targetUserIds,
        targetInstallIds: input.targetInstallIds,
        featureKeys: input.featureKeys,
        releaseNotes: input.releaseNotes,
        suiteId: `${input.productId}-installer-release`,
        topology: `${input.productId}-installer-release`,
        sites: ['internal-main', 'domestic-main'],
        e2eResult: input.e2eResult,
        createdBy: 'desktop-admin',
        requestId: `desktop-release-upload-${Date.now()}`
      }
    : {
        releaseId: input.releaseId,
        channel: input.channel,
        productId: input.productId,
        appId: input.productId,
        launcherComponentId: input.componentId,
        launcherUpdatePolicy: 'renderer-ui',
        launcherCurrentVersion: input.currentVersion,
        launcherTargetVersion: input.version,
        appComponentId: `${input.productId}-config`,
        appUpdatePolicy: 'config-snapshot',
        appCurrentVersion: input.currentVersion,
        appTargetVersion: input.version,
        artifactKind: 'renderer-ui',
        artifactVersion: input.version,
        artifactUrl,
        artifactDigest: artifact.digest,
        artifactSizeBytes: artifact.sizeBytes,
        artifactPlatform: input.platform,
        artifactArch: input.arch,
        artifactFileName: artifact.fileName || input.fileName,
        activationMode: 'hot-auto',
        deliveryMode: 'prompt-download-restart',
        rolloutStrategy: input.rolloutStrategy,
        rolloutPercentage: input.rolloutPercentage,
        rolloutRings: ['internal-dogfood', 'canary', 'stable'],
        featureKeys: input.featureKeys?.length ? input.featureKeys : [`${input.productId}.release.hot-update`],
        targetUserIds: input.targetUserIds,
        targetInstallIds: input.targetInstallIds,
        releaseNotes: input.releaseNotes,
        suiteId: `${input.productId}-hot-release`,
        topology: `${input.productId}-hot-release`,
        sites: ['internal-main', 'domestic-main'],
        e2eResult: input.e2eResult,
        createdBy: 'desktop-admin',
        requestId: `desktop-release-upload-${Date.now()}`
      };
}

function absoluteReleaseArtifactUrl(value) {
  if (!value) return null;
  const text = String(value);
  if (/^https?:\/\//i.test(text)) return text;
  return `${normalizedServerBase()}${text.startsWith('/') ? text : `/${text}`}`;
}

function renderUserServiceSummary(user, draft) {
  const effectiveUser = user || { roleIds: draft?.roleIds || (draft?.roleId ? [draft.roleId] : []) };
  return `
    <div class="user-drawer-summary">
      <article>
        <span>Kind</span>
        <strong>${escapeHtml(userKind(effectiveUser))}</strong>
      </article>
      <article>
        <span>Internal usage</span>
        <strong>${escapeHtml(userInternalUsage(effectiveUser))}</strong>
      </article>
      <article>
        <span>Services</span>
        <strong>${escapeHtml(userEnabledServices(effectiveUser).join(' / '))}</strong>
      </article>
    </div>
  `;
}

function userOverseaAccessActionState(currentSiteIds, desiredSiteIds, busy = false) {
  const current = uniqueStringList(currentSiteIds);
  const desired = uniqueStringList(desiredSiteIds);
  return {
    updateDisabled: busy || desired.length === 0,
    updateLabel: busy
      ? 'Saving Access'
      : desired.length === 0
        ? 'Select a site'
        : current.length === 0
          ? `Enable Access (${desired.length})`
          : `Update Access (${desired.length})`,
    disableDisabled: busy || current.length === 0
  };
}

function updateUserOverseaAccessActions(root = userEditorDrawer) {
  if (!root || state.userCenter.drawer?.mode !== 'edit') return;
  const desiredSiteIds = [...root.querySelectorAll('[data-oversea-site]:checked')]
    .map((item) => item.value)
    .filter(Boolean);
  state.userCenter.drawer.overseaSiteIds = desiredSiteIds;
  const entitlement = entitlementForUser(state.userCenter.drawer.userId);
  const action = userOverseaAccessActionState(
    asArray(entitlement?.siteIds),
    desiredSiteIds,
    state.userCenter.overseaBusy === true
  );
  const update = root.querySelector('[data-oversea-assign]');
  if (update) {
    update.textContent = action.updateLabel;
    update.disabled = action.updateDisabled;
  }
  const disable = root.querySelector('[data-oversea-disable]');
  if (disable) disable.disabled = action.disableDisabled;
}

function renderUserOverseaEditor(user) {
  const userId = user?.userId || '';
  const sites = overseaAuthoritySites();
  const entitlement = entitlementForUser(userId);
  const persistedSiteIds = asArray(entitlement?.siteIds);
  const draftSiteIds = (state.userCenter.drawer?.userId === userId && Array.isArray(state.userCenter.drawer.overseaSiteIds)
    ? state.userCenter.drawer.overseaSiteIds
    : persistedSiteIds).filter((siteId) => sites.includes(siteId));
  const selectedSiteIds = new Set(draftSiteIds);
  const accounts = asArray(entitlement?.accounts);
  const subscriptionUrl = entitlement?.status === 'active' ? userOverseaSubscriptionUrl(userId) : '';
  const feedback = state.userCenter.overseaFeedback;
  const action = userOverseaAccessActionState(persistedSiteIds, draftSiteIds, state.userCenter.overseaBusy === true);
  return `
    <section class="app-drawer-section">
      <div class="app-section-title">
        <span>04</span>
        <strong>Oversea access</strong>
      </div>
      <div class="foundation-checkbox-grid user-drawer-sites">
        ${sites.map((siteId) => `
          <label class="foundation-checkbox-option">
            <input type="checkbox" data-oversea-site value="${escapeHtml(siteId)}" ${selectedSiteIds.has(siteId) ? 'checked' : ''} />
            <span>${escapeHtml(siteId)}</span>
          </label>
        `).join('') || '<span class="oversea-boundary-note">No Oversea site is ready yet.</span>'}
      </div>
      <div class="foundation-operation-actions">
        <button class="primary-button" type="button" data-oversea-assign ${action.updateDisabled || !userId || !sites.length ? 'disabled' : ''}>
          ${escapeHtml(action.updateLabel)}
        </button>
        <button class="secondary-button danger-button" type="button" data-oversea-disable ${action.disableDisabled || !userId ? 'disabled' : ''}>
          Disable Access
        </button>
        <button class="secondary-button" type="button" data-oversea-sync-user ${state.userCenter.overseaBusy || state.userCenter.overseaSyncBusy || !userId || !accounts.length ? 'disabled' : ''}>
          ${state.userCenter.overseaSyncBusy ? 'Syncing' : 'Sync Runtime'}
        </button>
        ${feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</span>` : ''}
      </div>
      <div class="foundation-subscription-url">
        <span>Subscription URL <small>internal / H2O</small></span>
        <code>${escapeHtml(subscriptionUrl || 'Assign one or more Oversea sites to generate a user subscription URL')}</code>
      </div>
      ${renderUserOverseaPublicLink(userId, Boolean(subscriptionUrl))}
      <div class="user-runtime-list">
        ${accounts.map((account) => `
          <article>
            <strong>${escapeHtml(account.siteId)}</strong>
            <span>${escapeHtml(account.username || account.accountId)}</span>
            <small>${escapeHtml(account.runtimeSync?.status || 'unknown')}</small>
          </article>
        `).join('') || '<div class="empty-state">No runtime account selected.</div>'}
      </div>
    </section>
  `;
}

/**
 * The public link is a different credential from the internal URL above: H2O
 * carries a Bearer token, third-party clients such as Clash cannot, so they get a
 * revocable per-user token embedded in the path. The plaintext is returned once
 * at issue time, so it is surfaced here only right after a rotation.
 *
 * The same token is served on both faces of the network, so hand out both URLs
 * rather than guessing where the user's Clash runs: the 10.88.* admin origin only
 * resolves inside the VPN, and the public hostname only works from outside it.
 */
function renderUserOverseaPublicLink(userId, hasSubscription) {
  const link = state.userCenter.overseaLink || {};
  const forUser = link.userId === userId ? link : {};
  const loading = state.userCenter.overseaLinkLoading === true;
  const busy = state.userCenter.overseaLinkBusy === true || loading;
  const issued = forUser.issued || null;
  const meta = forUser.meta || null;
  const loadError = forUser.loadError || null;
  const urls = issued ? overseaPublicSubscriptionUrls(issued.path) : [];
  return `
    <div class="foundation-subscription-url">
      <span>External subscription URL <small>Clash / 第三方客户端 · 10-year revocable link</small></span>
      ${urls.length
        ? urls.map((item) => `
            <code data-oversea-public-url="${escapeHtml(item.url)}">${escapeHtml(item.label)} — ${escapeHtml(item.url)}</code>
          `).join('')
        : `<code>${escapeHtml(loadError
            ? `Unable to verify the current external link: ${loadError}. Retry before generating or rotating.`
            : meta
            ? `A link is active (issued ${formatTime(meta.issuedAt)}, expires ${formatTime(meta.expiresAt)}). Rotate to reveal a new URL.`
            : hasSubscription
              ? 'No external link yet. Generate one for Clash and other third-party clients.'
              : 'Assign Oversea access first.')}</code>`}
      <div class="foundation-operation-actions">
        <button class="secondary-button" type="button" data-oversea-link-issue ${busy || loadError || !userId || !hasSubscription ? 'disabled' : ''}>
          ${loading ? 'Loading link state' : busy ? 'Working' : meta || issued ? 'Rotate 10-year Link' : 'Generate 10-year Link'}
        </button>
        ${loadError ? '<button class="secondary-button" type="button" data-oversea-link-retry>Retry link state</button>' : ''}
        ${urls.map((item) => `
          <button class="secondary-button" type="button" data-oversea-link-copy="${escapeHtml(item.url)}">Copy ${escapeHtml(item.label)}</button>
        `).join('')}
        ${meta || issued ? `<button class="secondary-button" type="button" data-oversea-link-revoke ${busy || loadError ? 'disabled' : ''}>Revoke</button>` : ''}
        ${issued ? '<span class="profile-feedback" data-kind="warning">Copy it now; only metadata is retrievable afterwards.</span>' : ''}
        ${forUser.feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(forUser.feedback.kind)}">${escapeHtml(forUser.feedback.message)}</span>` : ''}
      </div>
    </div>
  `;
}

/** Intranet first (that is where the admin sits), then the public hostname. */
function overseaPublicSubscriptionUrls(path) {
  const suffix = String(path || '');
  if (!suffix) return [];
  const candidates = [
    { label: '内网', url: `${normalizedServerBase()}${suffix}` },
    { label: '外网', url: `${overseaPublicSubscriptionBase()}${suffix}` }
  ];
  const seen = new Set();
  return candidates.filter((item) => {
    if (!item.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

/**
 * Public links must be handed out on the public hostname, not the 10.88.* admin
 * origin: that address only resolves inside the VPN, which is exactly what a
 * third-party client cannot reach.
 */
function overseaPublicSubscriptionBase() {
  const selected = state.domesticRuntime?.selectedSiteId;
  const configs = asArray(state.domesticRuntime?.configs);
  const config = configs.find((item) => item?.siteId === selected) || configs[0] || null;
  const configured = String(config?.edge?.publicBaseUrl || '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  return 'https://h2i.minsight-ai.com';
}

async function ensureSystemSubscriptionAccounts() {
  if (state.userCenter.systemSubscriptionBusy) return;
  state.userCenter.systemSubscriptionBusy = true;
  state.userCenter.systemSubscriptionFeedback = { kind: 'info', message: 'Ensuring Internal system subscription accounts...' };
  renderUserEditorDrawer();
  try {
    const payload = await fetchJson('/internal/v1/user-center/system-subscriptions/ensure', {
      method: 'POST',
      body: {
        requestedBy: 'desktop-admin',
        requestId: `desktop-system-subscriptions-ensure-${Date.now()}`
      }
    });
    state.userCenter.systemSubscriptions = payload.catalog || state.userCenter.systemSubscriptions;
    const ensured = asArray(payload.ensure?.accounts).length;
    state.userCenter.systemSubscriptionFeedback = {
      kind: payload.ensure?.status === 'blocked' ? 'error' : 'success',
      message: ensured
        ? `${ensured} system account(s) ensured. Run Oversea Install/Sync for channels still pending.`
        : payload.ensure?.nextAction || 'No active Oversea site could be ensured.'
    };
    renderFoundationGrid(state.dashboard?.overview || {});
  } catch (error) {
    state.userCenter.systemSubscriptionFeedback = { kind: 'error', message: error.message };
  } finally {
    state.userCenter.systemSubscriptionBusy = false;
    renderUserEditorDrawer();
  }
}

async function revealSystemSubscription(siteId) {
  if (!siteId || state.userCenter.systemSubscriptionBusy) return;
  const secretGeneration = state.userCenter.systemSubscriptionSecretGeneration;
  state.userCenter.systemSubscriptionBusy = true;
  state.userCenter.systemSubscriptionFeedback = { kind: 'info', message: `Revealing ${siteId} for this session...` };
  renderUserEditorDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/user-center/system-subscriptions/sites/${encodeURIComponent(siteId)}/reveal`, {
      method: 'POST',
      body: {}
    });
    if (secretGeneration !== state.userCenter.systemSubscriptionSecretGeneration) return;
    const subscription = payload.subscription || null;
    state.userCenter.systemSubscriptionSecrets = {
      ...state.userCenter.systemSubscriptionSecrets,
      [siteId]: subscription
    };
    state.userCenter.systemSubscriptionFeedback = {
      kind: 'success',
      message: `${siteId} revealed in Admin memory. The IP and HTTPS domain URLs remain available after closing this drawer until the server, ops token, or page changes.`
    };
  } catch (error) {
    if (secretGeneration === state.userCenter.systemSubscriptionSecretGeneration) {
      state.userCenter.systemSubscriptionFeedback = { kind: 'error', message: error.message };
    }
  } finally {
    if (secretGeneration === state.userCenter.systemSubscriptionSecretGeneration) {
      state.userCenter.systemSubscriptionBusy = false;
      renderUserEditorDrawer();
    }
  }
}

async function copySystemSubscriptionValue(value, label) {
  if (!value) return;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(value);
    state.userCenter.systemSubscriptionFeedback = { kind: 'success', message: `${label} copied.` };
  } catch (error) {
    state.userCenter.systemSubscriptionFeedback = { kind: 'error', message: `Copy failed: ${error.message}` };
  }
  renderUserEditorDrawer();
}

function systemSubscriptionFeedbackKind(status) {
  if (status === 'ready') return 'success';
  if (status === 'pending-sync') return 'warning';
  if (status === 'blocked') return 'error';
  return 'info';
}

async function changeSystemAggregateLink(revoke = false) {
  const active = state.userCenter.systemSubscriptions?.aggregate?.link;
  if ((revoke || active) && !window.confirm(revoke
    ? '撤销系统聚合链接？使用此链接的客户端将无法刷新。单节点旧链接不受影响。'
    : '轮换系统聚合链接会使旧聚合链接失效。继续？')) return;
  const generation = state.userCenter.systemSubscriptionSecretGeneration;
  state.userCenter.systemSubscriptionBusy = true;
  renderUserEditorDrawer();
  try {
    const result = await fetchJson('/internal/v1/user-center/system-subscriptions/subscription-link', { method: revoke ? 'DELETE' : 'POST' });
    if (generation !== state.userCenter.systemSubscriptionSecretGeneration) return;
    state.userCenter.systemSubscriptionSecrets.__aggregate = revoke ? null : result.link;
    if (state.userCenter.systemSubscriptions) {
      state.userCenter.systemSubscriptions.aggregate = { selection: 'manual', mixedPort: 7890, link: revoke ? null : {
        issuedAt: result.link.issuedAt, expiresAt: result.link.expiresAt
      } };
    }
    state.userCenter.systemSubscriptionFeedback = { kind: 'success', message: revoke ? '系统聚合链接已撤销。' : '聚合链接已生成，请复制保存。新增节点同步就绪后刷新同一链接即可。' };
  } catch (error) {
    if (generation === state.userCenter.systemSubscriptionSecretGeneration) {
      state.userCenter.systemSubscriptionFeedback = { kind: 'error', message: error.message };
    }
  } finally {
    if (generation === state.userCenter.systemSubscriptionSecretGeneration) {
      state.userCenter.systemSubscriptionBusy = false;
      renderUserEditorDrawer();
    }
  }
}

function systemAggregateCopyUrl() {
  const cached = state.userCenter.systemSubscriptionSecrets?.__aggregate;
  const active = state.userCenter.systemSubscriptions?.aggregate?.link;
  if (!cached?.url || !active || !(Date.parse(active.expiresAt) > Date.now()) || cached.issuedAt !== active.issuedAt || cached.expiresAt !== active.expiresAt) return null;
  const url = new URL(cached.url);
  url.searchParams.set('bandwidth', state.userCenter.systemSubscriptionBandwidth || 'unlimited');
  return url.toString();
}

function renderSystemSubscriptionsDrawer() {
  const catalog = state.userCenter.systemSubscriptions;
  const items = asArray(catalog?.subscriptions);
  const summary = catalog?.summary || {};
  const aggregateUrl = systemAggregateCopyUrl();
  const aggregateActive = catalog?.aggregate?.link;
  const feedback = state.userCenter.systemSubscriptionFeedback;
  const busy = state.userCenter.systemSubscriptionBusy;
  userEditorBackdrop.hidden = false;
  userEditorDrawer.hidden = false;
  userEditorDrawer.innerHTML = `
    <div class="app-editor-form system-subscriptions-drawer" data-system-subscriptions-drawer>
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">User Center · System</span>
          <h2 id="user-editor-title">Subscriptions</h2>
          <p>置顶的系统订阅目录。不可登录、不可设密码，不参与 MX-H2I 用户 OAuth 或现有 7788 ensure-subscription。</p>
        </div>
        <button class="icon-button app-drawer-close" type="button" data-system-subscriptions-close aria-label="Close system subscriptions">×</button>
      </header>
      <div class="app-drawer-scroll">
        <section class="app-drawer-section">
          <div class="app-section-title"><span>01</span><strong>System account boundary</strong></div>
          <div class="user-drawer-summary">
            <article><span>Identity</span><strong>subscriptions</strong><small>immutable / login disabled</small></article>
            <article><span>Traffic quota</span><strong>Unlimited</strong><small>no byte cap / reset / expiry</small></article>
            <article><span>Channels</span><strong>${escapeHtml(`${summary.ready || 0}/${summary.total || items.length} ready`)}</strong><small>Internal pushes, Oversea serves</small></article>
          </div>
          <div class="system-subscription-warning">Each ready site uses one long-lived system Basic account for both the direct-IP URL and the HTTPS domain URL. Treat both URLs as secrets. MX only reveals and copies them; the consuming application owns its local listener. The single-site YAML below declares 7788; use the consuming application's provider/override option if its existing 7890 listener must remain unchanged.</div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title"><span>02</span><strong>聚合订阅 · 手动选择节点</strong></div>
          <article class="system-subscription-card system-aggregate-card" data-state="ready">
            <p>一条 HTTPS 链接包含所有已同步就绪的系统节点。无 Oversea-Auto；首次导入停在“请先选择节点”，已选节点故障不跨地区切换。</p>
            <p>默认遵循各节点已部署策略：限速节点保留原速率，不限速节点不设固定带宽。新节点同步完成后刷新此链接即可，无需重新签发。</p>
            <label class="form-field"><span>不限速节点的客户端带宽选项</span>
              <select data-system-aggregate-bandwidth>
                ${[['unlimited', '不设固定速率'], ['30', '30 Mbps'], ['50', '50 Mbps'], ['100', '100 Mbps']].map(([value, label]) => `<option value="${value}" ${(state.userCenter.systemSubscriptionBandwidth || 'unlimited') === value ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
            <div class="foundation-subscription-url"><span>HTTPS 聚合链接 · token 认证 · mixed-port 7890</span>
              <code>${escapeHtml(aggregateUrl || (aggregateActive ? '链接已签发；明文仅在生成时返回。已有链接可继续使用。' : '尚未生成聚合链接'))}</code>
            </div>
            <div class="foundation-operation-actions">
              <button class="secondary-button" type="button" data-system-aggregate-issue ${busy ? 'disabled' : ''}>${aggregateActive ? '轮换聚合链接' : '生成聚合链接'}</button>
              <button class="secondary-button" type="button" data-system-aggregate-copy ${aggregateUrl ? '' : 'disabled'}>复制 HTTPS 聚合链接</button>
              <button class="secondary-button" type="button" data-system-aggregate-revoke ${busy || !aggregateActive ? 'disabled' : ''}>撤销聚合链接</button>
            </div>
            <small>服务器 CLI 可使用同一链接配合 --instance / --mixed-port / --node 固定出口。修改节点服务器限速请编辑该站点 SSH 配置，再执行 Sync Remote。</small>
          </article>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title"><span>03</span><strong>System subscription channels</strong></div>
          <div class="system-subscription-list">
            ${items.map((item) => {
              const delivery = item.delivery || {};
              const client = item.client || {};
              const secret = state.userCenter.systemSubscriptionSecrets?.[item.siteId] || null;
              const directUrl = secret?.urls?.directIp || secret?.url || null;
              const domainUrl = secret?.urls?.domain || null;
              const directValue = directUrl || delivery.urlMasked || 'Endpoint pending configuration';
              const domainValue = domainUrl || delivery.domainUrlMasked || (secret ? 'HTTPS domain is not configured' : 'Reveal to show the HTTPS domain URL');
              const canReveal = item.status === 'ready' && delivery.auth?.passwordAvailable;
              return `
                <article class="system-subscription-card" data-state="${escapeHtml(item.status || 'blocked')}">
                  <header>
                    <span><strong>${escapeHtml(item.label || item.siteId)}</strong><small>${escapeHtml(item.siteId || '-')}</small></span>
                    <span class="profile-feedback" data-kind="${escapeHtml(systemSubscriptionFeedbackKind(item.status))}">${escapeHtml(item.status || 'blocked')}</span>
                  </header>
                  <div class="system-subscription-facts">
                    <span><small>Delivery</small><strong>Direct IP · HTTP Basic · :${escapeHtml(String(delivery.port || 3434))}</strong></span>
                    <span><small>Domain</small><strong>HTTPS · same stable Basic account</strong></span>
                    <span><small>YAML</small><strong>mixed-port ${escapeHtml(String(client.mixedPort || 7788))} · manual URL import</strong></span>
                    <span><small>Policy</small><strong>Unlimited traffic · 50 Mbps hints</strong></span>
                  </div>
                  <div class="foundation-subscription-url">
                    <span>${secret ? 'IP URL · clear text' : 'IP URL · masked'}</span>
                    <code>${escapeHtml(directValue)}</code>
                  </div>
                  <div class="foundation-subscription-url">
                    <span>${domainUrl ? 'Domain URL · HTTPS · clear text' : 'Domain URL · HTTPS'}</span>
                    <code>${escapeHtml(domainValue)}</code>
                  </div>
                  <p>${escapeHtml(item.statusReason || '')}</p>
                  <p>聚合出口策略：${escapeHtml(!item.bandwidth?.deployed ? '尚无已部署策略' : item.bandwidth.deployed.mode === 'unlimited' ? '服务器不限速' : `服务器上传 ${item.bandwidth?.deployed?.upMbps || 30} / 下载 ${item.bandwidth?.deployed?.downMbps || 30} Mbps`)}${item.bandwidth?.pending ? ' · 新策略等待 Sync Remote' : ''}</p>
                  <div class="foundation-operation-actions">
                    <button class="secondary-button" type="button" data-system-subscription-reveal="${escapeHtml(item.siteId)}" ${busy || !canReveal ? 'disabled' : ''}>${secret ? 'Reveal Again' : 'Reveal'}</button>
                    ${secret ? `
                      <button class="secondary-button" type="button" data-system-subscription-copy-ip="${escapeHtml(item.siteId)}" ${canReveal && directUrl ? '' : 'disabled'}>Copy IP</button>
                      <button class="secondary-button" type="button" data-system-subscription-copy-domain="${escapeHtml(item.siteId)}" ${canReveal && domainUrl ? '' : 'disabled'}>Copy Domain</button>
                    ` : ''}
                  </div>
                </article>
              `;
            }).join('') || '<div class="empty-state">No Oversea sites are registered. Register a site before ensuring a system subscription.</div>'}
          </div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title"><span>04</span><strong>Activation</strong></div>
          <p class="system-subscription-note">Ensure creates only the Internal credential. A channel stays pending until the normal Oversea Install/Sync deploys the stack and returns passing worker evidence. This keeps live user networking untouched.</p>
          ${feedback ? `<div class="feedback ${escapeHtml(feedback.kind || 'info')}">${escapeHtml(feedback.message || '')}</div>` : ''}
        </section>
      </div>
      <footer class="app-drawer-actions">
        <button class="secondary-button" type="button" data-system-subscriptions-ensure ${busy ? 'disabled' : ''}>${busy ? 'Working...' : 'Ensure System Accounts'}</button>
        <span class="user-drawer-action-spacer"></span>
        <button class="secondary-button" type="button" data-system-subscriptions-close>Close</button>
      </footer>
    </div>
  `;
  userEditorDrawer.querySelector('[data-system-aggregate-issue]')?.addEventListener('click', () => void changeSystemAggregateLink());
  userEditorDrawer.querySelector('[data-system-aggregate-revoke]')?.addEventListener('click', () => void changeSystemAggregateLink(true));
  userEditorDrawer.querySelector('[data-system-aggregate-copy]')?.addEventListener('click', () => void copySystemSubscriptionValue(systemAggregateCopyUrl(), 'HTTPS 聚合链接'));
  userEditorDrawer.querySelector('[data-system-aggregate-bandwidth]')?.addEventListener('change', event => {
    state.userCenter.systemSubscriptionBandwidth = event.target.value;
    renderUserEditorDrawer();
  });
  for (const close of userEditorDrawer.querySelectorAll('[data-system-subscriptions-close]')) {
    close.addEventListener('click', () => closeUserEditorDrawer());
  }
  userEditorDrawer.querySelector('[data-system-subscriptions-ensure]')
    ?.addEventListener('click', () => void ensureSystemSubscriptionAccounts());
  for (const reveal of userEditorDrawer.querySelectorAll('[data-system-subscription-reveal]')) {
    reveal.addEventListener('click', () => void revealSystemSubscription(reveal.dataset.systemSubscriptionReveal));
  }
  for (const copy of userEditorDrawer.querySelectorAll('[data-system-subscription-copy-ip]')) {
    copy.addEventListener('click', () => {
      const secret = state.userCenter.systemSubscriptionSecrets?.[copy.dataset.systemSubscriptionCopyIp];
      void copySystemSubscriptionValue(secret?.urls?.directIp || secret?.url, 'Direct-IP subscription URL');
    });
  }
  for (const copy of userEditorDrawer.querySelectorAll('[data-system-subscription-copy-domain]')) {
    copy.addEventListener('click', () => {
      const secret = state.userCenter.systemSubscriptionSecrets?.[copy.dataset.systemSubscriptionCopyDomain];
      void copySystemSubscriptionValue(secret?.urls?.domain, 'HTTPS domain subscription URL');
    });
  }
}

function userAppOptions(value) {
  const selected = stringListFromText(value || '');
  const catalog = new Map(asArray(state.appCenterApps).map(app => [app.appId, app]));
  for (const id of selected) if (!catalog.has(id)) catalog.set(id, { appId: id, displayName: '历史应用（未在目录中）' });
  return [...catalog.values()].map(app => `<option value="${escapeHtml(app.appId)}" ${selected.includes(app.appId) ? 'selected' : ''}>${escapeHtml(app.displayName || app.appId)} · ${escapeHtml(app.appId)}${app.enabled === false ? '（已停用）' : ''}</option>`).join('');
}

function renderUserEditorDrawer() {
  if (!userEditorBackdrop || !userEditorDrawer) return;
  const drawer = state.userCenter.drawer;
  if (!drawer) {
    userEditorBackdrop.hidden = true;
    userEditorDrawer.hidden = true;
    userEditorDrawer.innerHTML = '';
    return;
  }
  if (drawer.mode === 'system-subscriptions') {
    renderSystemSubscriptionsDrawer();
    return;
  }
  const editing = drawer.mode === 'edit';
  const user = editing ? userCenterUserById(drawer.userId) : null;
  const draft = drawer.draft || createUserEditorDraft(drawer.mode, drawer.userId);
  const roleOptions = userRoleDropdownOptions(false);
  const selectedRoleIds = draft.roleIds || user?.roleIds || [draft.roleId || defaultUserRoleId()];
  // Preserve roles not present in a stale catalog until the operator explicitly removes them.
  const editorRoles = [...roleOptions, ...selectedRoleIds.filter(id => !roleOptions.some(r => r.value === id)).map(id => ({ value: id, label: id }))];
  const title = editing ? `Edit ${user?.displayName || draft.displayName || draft.userId}` : 'New User';
  const feedback = state.userCenter.feedback;
  const protectedUser = editing && ['usr_demo_admin', 'usr_demo_user'].includes(drawer.userId);
  userEditorBackdrop.hidden = false;
  userEditorDrawer.hidden = false;
  userEditorDrawer.innerHTML = `
    <form class="app-editor-form" data-user-editor>
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">User Center</span>
          <h2 id="user-editor-title">${escapeHtml(title)}</h2>
          <p>${escapeHtml(editing ? `${user?.account || draft.account || user?.email || draft.email || '-'} / ${user?.status || 'active'}` : 'Create a User Center subject, local login, profile and optional Oversea access.')}</p>
        </div>
        <button class="icon-button app-drawer-close" type="button" data-user-editor-close aria-label="Close user editor">×</button>
      </header>

      <div class="app-drawer-scroll">
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>01</span>
            <strong>Basic identity</strong>
          </div>
          <div class="app-editor-grid">
            <label class="app-form-field">
              <span>User ID</span>
              <input data-user-editor-field="userId" value="${escapeHtml(draft.userId || '')}" ${editing ? 'readonly' : ''} placeholder="auto from account" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Account</span>
              <input data-user-editor-field="account" value="${escapeHtml(draft.account || '')}" placeholder="bmyq" autocomplete="username" />
            </label>
            <label class="app-form-field">
              <span>Email</span>
              <input data-user-editor-field="email" value="${escapeHtml(draft.email || '')}" placeholder="optional@example.com" autocomplete="email" />
            </label>
            <label class="app-form-field">
              <span>Display Name</span>
              <input data-user-editor-field="displayName" value="${escapeHtml(draft.displayName || '')}" placeholder="MX User" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>${editing ? 'New Password' : 'Password'}</span>
              <input type="password" data-user-editor-field="password" value="${escapeHtml(draft.password || '')}" placeholder="${editing ? 'enter only when changing password' : 'optional local password'}" autocomplete="new-password" />
            </label>
            <label class="app-form-field">
              <span>Confirm Password</span>
              <input type="password" data-user-editor-field="passwordConfirm" value="${escapeHtml(draft.passwordConfirm || '')}" placeholder="repeat the new password" autocomplete="new-password" />
            </label>
            <fieldset class="app-form-field app-form-wide user-role-selector">
              <legend>角色与应用授权（可多选）</legend>
              <p class="muted">MX Admin 管理 Launcher；MinCave、Hub、Pay 的权限分别授权。MinCave 管理员和员工只能选择一种；取消两种角色将停用 MinCave，不影响其他应用。邀请注册后也可在这里授权，保存后无需重新部署。明确禁止的应用仍不能登录。</p>
              <div class="app-editor-grid">${editorRoles.map(role => `<label class="app-checkbox"><input type="checkbox" data-user-role data-user-editor-field="roles" value="${escapeHtml(role.value)}" ${selectedRoleIds.includes(role.value) ? 'checked' : ''} /><span>${escapeHtml(role.label)}</span></label>`).join('')}</div>
            </fieldset>
          </div>
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>02</span>
            <strong>Profile and attributes</strong>
          </div>
          <div class="app-editor-grid">
            <label class="app-form-field">
              <span>Title</span>
              <input data-user-editor-field="title" value="${escapeHtml(draft.title || '')}" placeholder="operator / admin / visitor" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Department</span>
              <input data-user-editor-field="department" value="${escapeHtml(draft.department || '')}" placeholder="Internal / Domestic / Partner" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Location</span>
              <input data-user-editor-field="location" value="${escapeHtml(draft.location || '')}" placeholder="Shanghai / remote" autocomplete="off" />
            </label>
            <label class="app-form-field app-form-wide">
              <span>Address</span>
              <input data-user-editor-field="address" value="${escapeHtml(draft.address || '')}" placeholder="optional office or delivery address" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Home App</span>
              <input data-user-editor-field="homeAppId" value="${escapeHtml(draft.homeAppId || '')}" placeholder="mx-h2i / luopan" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Registered By · 兼容归属</span>
              <input data-user-editor-field="registeredByAppId" value="${escapeHtml(draft.registeredByAppId || '')}" placeholder="mx-h2i / luopan" autocomplete="off" />
            </label>
            ${editing ? `<div class="app-form-field app-form-wide"><span>首次注册来源（只读）</span><p>${user?.registration ? `${escapeHtml(user.registration.source.appId)} · ${escapeHtml(user.registration.source.appOrigin)}<br>客户端 ${escapeHtml(user.registration.source.clientId)} · ${escapeHtml(user.registration.method)} · 策略 v${escapeHtml(user.registration.policyVersion)}<br>${escapeHtml(user.registration.registeredAt)}` : '未记录统一注册来源，不根据应用归属推断。'}</p></div>` : ''}
            <div class="app-form-field app-form-wide">
              <label for="user-allowed-apps">额外允许的应用 · Allowed Apps</label>
              <select id="user-allowed-apps" multiple data-user-editor-field="allowedAppIds" aria-label="额外允许的应用" aria-describedby="user-app-access-help" data-placeholder="未额外授权，遵循应用策略">${userAppOptions(draft.allowedAppIds)}</select>
              <small id="user-app-access-help">为空时仍按应用策略判断：公开应用可访问，需登录的应用登录后可用，私有应用需要授权。此处不授予工作台管理权限、网络权限或 Hub 租户权限。</small>
              ${state.appCenterAppsError ? '<small>应用目录暂不可用，已保存的应用仍保留。</small>' : ''}
            </div>
            <div class="app-form-field app-form-wide">
              <label for="user-denied-apps">明确禁止的应用 · Denied Apps</label>
              <select id="user-denied-apps" multiple data-user-editor-field="deniedAppIds" aria-label="明确禁止的应用" data-placeholder="无额外禁止">${userAppOptions(draft.deniedAppIds)}</select>
              <small>明确禁止优先于公开应用、额外授权和管理员通行。MX-H2I 登录及产品网络准入会校验禁止名单；其他应用独立入口及内部数据权限由各应用管理。</small>
            </div>
            <label class="app-form-field app-form-wide">
              <span>Attributes JSON</span>
              <textarea data-user-editor-field="attributesJson" rows="5" spellcheck="false" placeholder="{ }">${escapeHtml(draft.attributesJson || '{}')}</textarea>
            </label>
          </div>
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>03</span>
            <strong>Service access</strong>
          </div>
          ${renderUserServiceSummary(user, draft)}
          <div class="user-scope-list">
            ${renderChipList(scopesForRoleIds(selectedRoleIds).slice(0, 10), 'info')}
          </div>
        </section>

        ${editing && user ? renderUserOverseaEditor(user) : `
          <section class="app-drawer-section">
            <div class="app-section-title">
              <span>04</span>
              <strong>Oversea access</strong>
            </div>
            ${overseaAuthoritySites().length ? `
              <label class="foundation-checkbox-option user-create-oversea">
                <input type="checkbox" data-user-editor-field="provisionOversea" ${draft.provisionOversea ? 'checked' : ''} />
                <span>Provision default Oversea access on save</span>
              </label>
              <div class="user-scope-list">
                ${renderChipList(overseaAuthoritySites(), 'info')}
              </div>
            ` : '<div class="empty-state">Save the user before assigning Oversea access.</div>'}
          </section>
        `}

        ${feedback ? `<div class="feedback ${escapeHtml(feedback.kind || 'info')}">${escapeHtml(feedback.message || '')}</div>` : ''}
      </div>

      <footer class="app-drawer-actions">
        ${editing ? `<button class="secondary-button danger-button user-delete-button" type="button" data-user-editor-delete ${state.userCenter.busy || protectedUser ? 'disabled' : ''} title="${protectedUser ? 'Built-in bootstrap users cannot be deleted' : 'Delete this user and local user-scoped records'}">Delete User</button>` : ''}
        <span class="user-drawer-action-spacer"></span>
        ${editing ? `<button class="secondary-button" type="button" data-user-editor-password ${state.userCenter.busy ? 'disabled' : ''}>Update Password</button>` : ''}
        <button class="secondary-button" type="button" data-user-editor-cancel>Cancel</button>
        <button class="primary-button" type="submit" ${state.userCenter.busy ? 'disabled' : ''}>${state.userCenter.busy ? 'Saving...' : 'Save User'}</button>
      </footer>
    </form>
  `;
  bindUserEditorDrawerControls();
}

function bindUserEditorDrawerControls() {
  if (!userEditorDrawer || userEditorDrawer.hidden) return;
  const form = userEditorDrawer.querySelector('[data-user-editor]');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void saveUserCenterUserFromEditor(form);
  });
  for (const close of userEditorDrawer.querySelectorAll('[data-user-editor-close], [data-user-editor-cancel]')) {
    close.addEventListener('click', () => closeUserEditorDrawer());
  }
  const updatePassword = userEditorDrawer.querySelector('[data-user-editor-password]');
  if (updatePassword) updatePassword.addEventListener('click', () => void updateUserCenterPasswordFromEditor(form));
  const deleteUser = userEditorDrawer.querySelector('[data-user-editor-delete]');
  if (deleteUser) deleteUser.addEventListener('click', () => void deleteUserCenterUserFromEditor());
  bindUserDropdownControls(userEditorDrawer);
  for (const control of userEditorDrawer.querySelectorAll('[data-user-editor-field]')) {
    control.addEventListener('input', () => {
      state.userCenter.drawer.draft = userEditorDraftFromForm(form);
      state.userCenter.feedback = null;
    });
    control.addEventListener('change', () => {
      state.userCenter.drawer.draft = userEditorDraftFromForm(form);
      state.userCenter.feedback = null;
      if (control.dataset.userEditorField === 'roleId') renderUserEditorDrawer();
    });
  }
  const assignOversea = userEditorDrawer.querySelector('[data-oversea-assign]');
  if (assignOversea) assignOversea.addEventListener('click', () => void assignUserOverseaFromAdmin());
  const disableOversea = userEditorDrawer.querySelector('[data-oversea-disable]');
  if (disableOversea) disableOversea.addEventListener('click', () => void disableUserOverseaFromAdmin());
  for (const site of userEditorDrawer.querySelectorAll('[data-oversea-site]')) {
    site.addEventListener('change', () => updateUserOverseaAccessActions(userEditorDrawer));
  }
  const syncOverseaUser = userEditorDrawer.querySelector('[data-oversea-sync-user]');
  if (syncOverseaUser) syncOverseaUser.addEventListener('click', () => void syncUserOverseaRuntimeFromAdmin());
  const issueLink = userEditorDrawer.querySelector('[data-oversea-link-issue]');
  if (issueLink) issueLink.addEventListener('click', () => void issueUserOverseaPublicLink());
  const retryLink = userEditorDrawer.querySelector('[data-oversea-link-retry]');
  if (retryLink) retryLink.addEventListener('click', () => retryUserOverseaPublicLinkMeta());
  const revokeLink = userEditorDrawer.querySelector('[data-oversea-link-revoke]');
  if (revokeLink) revokeLink.addEventListener('click', () => void revokeUserOverseaPublicLink());
  for (const copyLink of userEditorDrawer.querySelectorAll('[data-oversea-link-copy]')) {
    copyLink.addEventListener('click', () => {
      const url = copyLink.dataset.overseaLinkCopy || '';
      if (url) void navigator.clipboard?.writeText(url);
    });
  }
}

function overseaAuthoritySites() {
  return uniqueStringList(asArray(state.overseaOverview?.sites)
    .filter((site) => site.siteId && !site.archived && site.status === 'installed')
    .map((site) => site.siteId)).sort();
}

function cleanLauncherProductId(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeLauncherProductId(value) {
  const normalized = cleanLauncherProductId(value);
  return normalized || MX_H2I_PRODUCT_ID;
}

function normalizeStandaloneProductId(value) {
  const productId = normalizeLauncherProductId(value);
  if (productId === LAUNCHER_FOUNDATION_PRODUCT_ID) return MX_H2I_PRODUCT_ID;
  const product = launcherProductById(productId);
  return product && product.mode !== 'standalone' ? MX_H2I_PRODUCT_ID : productId;
}

function launcherProductDisplayName(productId, product = null) {
  if (productId === MX_H2I_PRODUCT_ID) return 'MX-H2I';
  if (productId === APP_CENTER_PRODUCT_ID) return 'AppCenter';
  if (productId === LAUNCHER_FOUNDATION_PRODUCT_ID) return 'Launcher Foundation';
  if (product?.displayName) return product.displayName;
  if (productId === 'h2o') return 'H2O';
  return productId
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || productId;
}

function productSecondOctetFromIp(value) {
  const address = String(value || '').split('/')[0];
  const parts = address.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return null;
  if (parts[0] !== 10 || parts[1] < 1 || parts[1] > 254 || parts[1] === 88) return null;
  return String(parts[1]);
}

function productSecondOctetFromProduct(product) {
  return productSecondOctetFromIp(product?.anonymousLeaseStart)
    || productSecondOctetFromIp(product?.userLeaseStart)
    || productSecondOctetFromIp(product?.anonymousCidr)
    || productSecondOctetFromIp(product?.userCidr);
}

function normalizeProductSecondOctet(value, fallback = '89') {
  const number = Number.parseInt(String(value ?? ''), 10);
  if (Number.isInteger(number) && number >= 1 && number <= 254 && number !== 88) return String(number);
  return fallback;
}

function defaultProductSecondOctet(productId, mode = 'standalone') {
  const product = launcherProductById(productId);
  const existing = productSecondOctetFromProduct(product);
  if (existing) return existing;
  if (productId === MX_H2I_PRODUCT_ID || productId === LAUNCHER_FOUNDATION_PRODUCT_ID) return '89';
  if (productId === APP_CENTER_PRODUCT_ID) return '92';
  if (productId === 'h2o') return '90';
  return nextAvailableProductSecondOctet(productId, mode);
}

function launcherAppDnsHostPart(appId) {
  return cleanLauncherProductId(appId) || 'app';
}

function launcherAppDefaultDnsHost(appId) {
  return `${launcherAppDnsHostPart(appId)}.${MX_DEFAULT_APP_DNS_ZONE}`;
}

function launcherAppDnsRouteId(host) {
  return `rp_${String(host || launcherAppDefaultDnsHost('app')).trim().toLowerCase()}`;
}

function launcherAppDefaultUpstreamUrl(templateId = 'standalone-service') {
  if (templateId === 'mx-h2i') return 'http://127.0.0.1:8080';
  if (templateId === 'luopan') return 'http://127.0.0.1:8080';
  return 'http://127.0.0.1:8080';
}

function launcherAppExistingDnsRoute(appId, host = '') {
  const normalizedHost = String(host || launcherAppDefaultDnsHost(appId)).trim().toLowerCase();
  const routeId = launcherAppDnsRouteId(normalizedHost);
  return asArray(state.dnsCenter.routes).find((route) => {
    const routeHost = String(route?.host || '').trim().toLowerCase();
    const routeKey = String(route?.routeId || '').trim().toLowerCase();
    return routeHost === normalizedHost || routeKey === routeId;
  }) || null;
}

function fallbackLauncherAppTemplateDefinitions() {
  return [
    {
      templateId: 'standalone-service',
      label: 'Standalone business app',
      detail: '创建独立 Launcher channel、ProductNetwork、DNS route 和 gateway upstream。',
      launcherMode: 'standalone',
      category: 'custom',
      dnsRouteEnabled: true
    },
    {
      templateId: 'luopan',
      label: 'Luopan',
      detail: '罗盘AI情报系统；默认独立 10.* 网段，并生成 luopan 域名入口。',
      appId: 'luopan',
      displayName: 'Luopan',
      category: 'custom',
      description: '罗盘AI情报系统',
      launcherMode: 'standalone',
      dnsRouteEnabled: true
    },
    {
      templateId: 'embed-runtime',
      label: 'Embed runtime app',
      detail: '复用 MX-H2I standalone channel，不新增本机网络 owner。',
      launcherMode: 'embed',
      category: 'platform',
      dnsRouteEnabled: true
    },
    {
      templateId: 'custom',
      label: 'Custom / imported manifest',
      detail: '保留当前字段；适合后续由 SDK manifest 或 k8s admin 回填。',
      dnsRouteEnabled: false
    }
  ];
}

function launcherAppTemplateDefinitions() {
  const remoteTemplates = asArray(state.appOnboardingTemplates)
    .filter((template) => template?.templateId && template?.label);
  return remoteTemplates.length ? remoteTemplates : fallbackLauncherAppTemplateDefinitions();
}

function launcherAppTemplateById(templateId) {
  return launcherAppTemplateDefinitions().find((template) => template.templateId === templateId)
    || launcherAppTemplateDefinitions()[0];
}

function inferLauncherAppTemplate(app) {
  if (!app) return 'standalone-service';
  if (app.appId === 'luopan') return 'luopan';
  const mode = launcherModeForApp(app);
  if (mode === 'embed') return 'embed-runtime';
  if (mode === 'standalone') return 'standalone-service';
  return 'custom';
}

function applyLauncherAppTemplateToDraft(draft, templateId, options = {}) {
  const template = launcherAppTemplateById(templateId);
  const forceIdentity = options.forceIdentity === true && !draft.builtin && !draft.systemOwned;
  const appId = forceIdentity && template.appId ? template.appId : cleanLauncherProductId(draft.appId);
  const launcherMode = template.launcherMode || draft.launcherMode || 'standalone';
  const nextDraft = {
    ...draft,
    onboardingTemplate: template.templateId,
    appId,
    displayName: forceIdentity && template.displayName ? template.displayName : draft.displayName,
    category: template.category || draft.category || 'custom',
    description: forceIdentity && template.description ? template.description : draft.description,
    launcherMode,
    standaloneChannelProductId: launcherMode === 'standalone'
      ? appId || draft.appId || MX_H2I_PRODUCT_ID
      : normalizeStandaloneProductId(draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID),
    dnsRouteEnabled: typeof template.dnsRouteEnabled === 'boolean' ? template.dnsRouteEnabled : draft.dnsRouteEnabled !== false
  };
  nextDraft.productSecondOctet = launcherMode === 'standalone'
    ? normalizeProductSecondOctet(draft.productSecondOctet, defaultProductSecondOctet(appId || draft.appId, launcherMode))
    : normalizeProductSecondOctet(draft.productSecondOctet, defaultProductSecondOctet(appId || draft.appId, launcherMode));
  if (!nextDraft.dnsHost || options.refreshDns === true || forceIdentity) {
    nextDraft.dnsHost = launcherAppDefaultDnsHost(appId || draft.appId);
  }
  if (!nextDraft.dnsTarget || nextDraft.dnsTarget === MX_INTERNAL_DNS_IP) {
    nextDraft.dnsTarget = materializedVipForStandaloneDraft(nextDraft, appId || draft.appId);
  }
  if (!nextDraft.dnsTargetUrl || options.refreshDns === true || forceIdentity) {
    nextDraft.dnsTargetUrl = launcherAppDefaultUpstreamUrl(template.templateId);
  }
  nextDraft.dnsRouteId = launcherAppDnsRouteId(nextDraft.dnsHost);
  nextDraft.dnsRouteTlsMode = nextDraft.dnsRouteTlsMode || 'internal';
  nextDraft.dnsRouteAuthRequired = nextDraft.dnsRouteAuthRequired !== false;
  return nextDraft;
}

function applyServerAppOnboardingDefaultsToDraft(draft, defaults, options = {}) {
  if (!defaults?.app) return draft;
  const app = defaults.app || {};
  const productNetwork = defaults.productNetwork || {};
  const dnsRoute = defaults.dnsRoute || {};
  const forceIdentity = options.forceIdentity === true && !draft.builtin && !draft.systemOwned;
  const appId = cleanLauncherProductId(forceIdentity || !draft.appId ? app.appId : draft.appId);
  const launcherMode = app.launcherMode === 'embed' ? 'embed' : 'standalone';
  return {
    ...draft,
    onboardingTemplate: defaults.template?.templateId || draft.onboardingTemplate || 'standalone-service',
    appId,
    displayName: forceIdentity || !draft.displayName ? app.displayName || draft.displayName : draft.displayName,
    category: app.category || draft.category || 'custom',
    description: forceIdentity || !draft.description ? app.description || draft.description : draft.description,
    launcherMode,
    standaloneChannelProductId: launcherMode === 'standalone'
      ? appId || app.appId || draft.appId || MX_H2I_PRODUCT_ID
      : normalizeStandaloneProductId(app.standaloneChannelProductId || draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID),
    productSecondOctet: normalizeProductSecondOctet(productSecondOctetFromIp(productNetwork.userCidr), draft.productSecondOctet),
    channels: uniqueStringList(app.channels).length ? uniqueStringList(app.channels) : draft.channels,
    permissions: uniqueStringList(app.permissions).length ? uniqueStringList(app.permissions) : draft.permissions,
    requiredCapabilities: uniqueStringList(app.requiredCapabilities).length ? uniqueStringList(app.requiredCapabilities) : draft.requiredCapabilities,
    accessDefaultDecision: app.accessPolicy?.defaultDecision || draft.accessDefaultDecision,
    accessAllowAdmin: typeof app.accessPolicy?.allowAdmin === 'boolean' ? app.accessPolicy.allowAdmin : draft.accessAllowAdmin,
    accessRequirePermissionGrant: typeof app.accessPolicy?.requirePermissionGrant === 'boolean' ? app.accessPolicy.requirePermissionGrant : draft.accessRequirePermissionGrant,
    accessAllowRoles: textFromStringList(app.accessPolicy?.allowRoles || stringListFromText(draft.accessAllowRoles)),
    accessAllowUserIds: textFromStringList(app.accessPolicy?.allowUserIds || stringListFromText(draft.accessAllowUserIds)),
    accessAllowOrgIds: textFromStringList(app.accessPolicy?.allowOrgIds || stringListFromText(draft.accessAllowOrgIds)),
    accessAllowRegisteredByAppIds: textFromStringList(app.accessPolicy?.allowRegisteredByAppIds || stringListFromText(draft.accessAllowRegisteredByAppIds)),
    accessAllowHomeAppIds: textFromStringList(app.accessPolicy?.allowHomeAppIds || stringListFromText(draft.accessAllowHomeAppIds)),
    updatePolicy: app.updatePolicy || draft.updatePolicy,
    dnsRouteEnabled: defaults.template?.dnsRouteEnabled !== false,
    dnsRouteId: dnsRoute.routeId || draft.dnsRouteId,
    dnsHost: dnsRoute.host || draft.dnsHost,
    dnsTarget: dnsRoute.dnsTarget || draft.dnsTarget || materializedVipForStandaloneDraft({ ...draft, appId, launcherMode }, appId),
    dnsTargetUrl: dnsRoute.targetUrl || draft.dnsTargetUrl,
    dnsRouteTlsMode: dnsRoute.tlsMode || draft.dnsRouteTlsMode || 'internal',
    dnsRouteAuthRequired: dnsRoute.authRequired !== false,
    serverOnboardingDefaults: defaults
  };
}

async function hydrateAppCatalogEditorDefaultsFromServer(options = {}) {
  const editor = state.appCatalogEditor;
  if (!editor?.draft) return;
  const requestKey = `${Date.now()}:${Math.random().toString(36).slice(2)}`;
  editor.defaultsRequestKey = requestKey;
  const draft = editor.draft;
  const payload = await loadAppOnboardingDefaults({
    templateId: draft.onboardingTemplate,
    appId: draft.appId,
    displayName: draft.displayName,
    category: draft.category,
    description: draft.description,
    launcherMode: draft.launcherMode,
    standaloneChannelProductId: draft.standaloneChannelProductId,
    dnsHost: draft.dnsHost,
    targetUrl: draft.dnsTargetUrl,
    requestedBy: 'desktop-admin'
  });
  if (!state.appCatalogEditor || state.appCatalogEditor.defaultsRequestKey !== requestKey) return;
  if (payload.defaults) {
    state.appCatalogEditor.draft = applyServerAppOnboardingDefaultsToDraft(state.appCatalogEditor.draft, payload.defaults, options);
    state.appOnboardingTemplatesError = null;
    renderAppEditorDrawer();
  } else if (payload.error) {
    state.appOnboardingTemplatesError = payload.error;
  }
}

function relayProductNetworkShape(secondOctet) {
  const octet = normalizeProductSecondOctet(secondOctet);
  return {
    userCidr: `10.${octet}.0.0/16`,
    feishuCidr: `10.${octet}.0.0/16`,
    anonymousCidr: `10.${octet}.0.0/16`,
    userLeaseStart: `10.${octet}.0.1`,
    userLeaseEnd: `10.${octet}.49.254`,
    feishuLeaseStart: `10.${octet}.50.1`,
    feishuLeaseEnd: `10.${octet}.99.254`,
    anonymousLeaseStart: `10.${octet}.100.1`,
    anonymousLeaseEnd: `10.${octet}.254.254`
  };
}

function launcherProductNetworkForDefault(productId) {
  if ([MX_H2I_PRODUCT_ID, APP_CENTER_PRODUCT_ID, 'h2o'].includes(productId)) {
    return launcherProductNetwork(productId);
  }
  return launcherProductById(productId);
}

function knownProductNetworkSecondOctets(excludingProductId = null) {
  const excluding = cleanLauncherProductId(excludingProductId);
  const byProduct = new Map();
  for (const productId of [MX_H2I_PRODUCT_ID, APP_CENTER_PRODUCT_ID, 'h2o']) {
    const product = launcherProductNetworkForDefault(productId);
    if (product?.productId) byProduct.set(product.productId, product);
  }
  for (const product of asArray(state.launcherProducts)) {
    if (product?.productId) byProduct.set(product.productId, product);
  }
  return [...byProduct.values()]
    .filter((product) => !excluding || product.productId !== excluding)
    .map((product) => ({
      product,
      secondOctet: productSecondOctetFromProduct(product)
    }))
    .filter((item) => item.secondOctet);
}

function nextAvailableProductSecondOctet(excludingProductId = null, mode = 'standalone') {
  const used = new Set(knownProductNetworkSecondOctets(excludingProductId).map((item) => Number(item.secondOctet)));
  const fallback = mode === 'standalone' ? 90 : 92;
  const maxUsed = [...used].reduce((max, value) => Number.isInteger(value) ? Math.max(max, value) : max, 88);
  for (let candidate = Math.max(fallback, maxUsed + 1); candidate <= 254; candidate += 1) {
    if (candidate !== 88 && !used.has(candidate)) return String(candidate);
  }
  for (let candidate = fallback; candidate <= 254; candidate += 1) {
    if (candidate !== 88 && !used.has(candidate)) return String(candidate);
  }
  return String(fallback);
}

function productNetworkSecondOctetConflict(secondOctet, excludingProductId = null) {
  const normalized = normalizeProductSecondOctet(secondOctet, '');
  if (!normalized) return null;
  return knownProductNetworkSecondOctets(excludingProductId)
    .find((item) => item.secondOctet === normalized)?.product || null;
}

function productIndexForSecondOctet(secondOctet, productId) {
  if (productId === MX_H2I_PRODUCT_ID) return 0;
  const octet = Number(normalizeProductSecondOctet(secondOctet, '90'));
  return Math.max(0, Math.min(164, octet - 90));
}

function serviceVipForProductSecondOctet(secondOctet, productId) {
  if (productId === MX_H2I_PRODUCT_ID) return '10.88.100.1';
  const index = productIndexForSecondOctet(secondOctet, productId);
  return `10.88.100.${Math.max(2, Math.min(254, 2 + index))}`;
}

function standaloneControlDefaults(productId, serviceVip) {
  const normalized = normalizeStandaloneProductId(productId || '');
  if (normalized === MX_H2I_PRODUCT_ID || normalized === LAUNCHER_FOUNDATION_PRODUCT_ID) {
    return {
      internalControlIp: MX_INTERNAL_DNS_IP,
      domesticGatewayIp: MX_DOMESTIC_RELAY_IP,
      dnsServer: MX_DOMESTIC_RELAY_IP
    };
  }
  return {
    internalControlIp: serviceVip,
    domesticGatewayIp: serviceVip,
    dnsServer: serviceVip
  };
}

function materializedVipForStandaloneDraft(draft, appId) {
  const mode = draft?.launcherMode === 'standalone' ? 'standalone' : 'embed';
  if (mode === 'standalone') {
    const secondOctet = normalizeProductSecondOctet(draft?.productSecondOctet, nextAvailableProductSecondOctet(appId || null, 'standalone'));
    return serviceVipForProductSecondOctet(secondOctet, appId);
  }
  const channelId = normalizeStandaloneProductId(draft?.standaloneChannelProductId || MX_H2I_PRODUCT_ID);
  const channel = launcherProductNetwork(channelId);
  return channel?.internalControlIp || channel?.serviceVip || MX_INTERNAL_DNS_IP;
}

function launcherAppEffectiveDnsTarget(draft, appId) {
  const materializedVip = materializedVipForStandaloneDraft(draft, appId);
  const defaults = standaloneControlDefaults(appId, materializedVip);
  return !draft?.dnsTarget || draft.dnsTarget === MX_INTERNAL_DNS_IP ? defaults.internalControlIp : draft.dnsTarget;
}

function relayEnrollmentDraftForRender(siteId, overrides = {}) {
  const previous = state.relayEnrollment.draft || {};
  const productId = normalizeStandaloneProductId(overrides.productId || previous.productId || MX_H2I_PRODUCT_ID);
  const product = launcherProductById(productId);
  const mode = (overrides.mode || product?.mode || previous.mode || (productId === MX_H2I_PRODUCT_ID ? 'standalone' : 'embed')) === 'standalone'
    ? 'standalone'
    : 'embed';
  const productSecondOctet = normalizeProductSecondOctet(
    overrides.productSecondOctet || (previous.productId === productId ? previous.productSecondOctet : null),
    productSecondOctetFromProduct(product) || defaultProductSecondOctet(productId, mode)
  );
  const draft = {
    productId,
    productSecondOctet,
    mode,
    identityKind: (overrides.identityKind || previous.identityKind) === 'user' ? 'user' : 'anonymous',
    siteId: previous.siteId || siteId || 'domestic-main',
    installId: previous.installId || defaultRelayEnrollmentDeviceId,
    deviceId: previous.deviceId || defaultRelayEnrollmentDeviceId,
    userId: previous.userId || '',
    deviceLabel: previous.deviceLabel || 'Desktop Admin',
    publicKey: previous.publicKey || state.domesticPeerDraft.publicKey || ''
  };
  state.relayEnrollment.draft = draft;
  return draft;
}

function relayEnrollmentDraftFromForm(root = foundationGrid) {
  const current = state.relayEnrollment.draft || {};
  const scope = root || foundationGrid || document;
  const productId = normalizeStandaloneProductId(blankToNull(scope.querySelector('[data-relay-field="productId"]')?.value) || current.productId || MX_H2I_PRODUCT_ID);
  const product = asArray(state.launcherProducts).find((item) => item?.productId === productId) || null;
  const rawMode = blankToNull(scope.querySelector('[data-relay-field="mode"]')?.value) || product?.mode || current.mode || 'standalone';
  const rawIdentityKind = blankToNull(scope.querySelector('[data-relay-field="identityKind"]')?.value) || current.identityKind || 'anonymous';
  const mode = rawMode === 'standalone' ? 'standalone' : 'embed';
  const productSecondOctet = normalizeProductSecondOctet(
    blankToNull(scope.querySelector('[data-relay-field="productSecondOctet"]')?.value) || current.productSecondOctet,
    productSecondOctetFromProduct(product) || defaultProductSecondOctet(productId, mode)
  );
  const draft = {
    productId,
    productSecondOctet,
    mode,
    identityKind: rawIdentityKind === 'user' ? 'user' : 'anonymous',
    siteId: blankToNull(scope.querySelector('[data-relay-field="siteId"]')?.value) || current.siteId || selectedDomesticSiteId() || 'domestic-main',
    installId: blankToNull(scope.querySelector('[data-relay-field="installId"]')?.value) || current.installId || defaultRelayEnrollmentDeviceId,
    deviceId: blankToNull(scope.querySelector('[data-relay-field="deviceId"]')?.value) || current.deviceId || defaultRelayEnrollmentDeviceId,
    userId: blankToNull(scope.querySelector('[data-relay-field="userId"]')?.value) || current.userId || '',
    deviceLabel: blankToNull(scope.querySelector('[data-relay-field="deviceLabel"]')?.value) || current.deviceLabel || 'Desktop Admin',
    publicKey: blankToNull(scope.querySelector('[data-relay-field="publicKey"]')?.value) || current.publicKey || ''
  };
  state.relayEnrollment.draft = draft;
  return draft;
}

function renderRelayProductOptions(selectedProductId) {
  const selectedStandaloneProductId = normalizeStandaloneProductId(selectedProductId);
  const hasMxH2iProduct = asArray(state.launcherProducts).some((product) => product?.productId === MX_H2I_PRODUCT_ID);
  const products = asArray(state.launcherProducts)
    .filter((product) => product?.mode === 'standalone')
    .filter((product) => !(hasMxH2iProduct && product?.productId === LAUNCHER_FOUNDATION_PRODUCT_ID));
  const optionProducts = products.length
    ? products
    : [
        { productId: MX_H2I_PRODUCT_ID, displayName: 'MX-H2I', mode: 'standalone', serviceVip: '10.88.100.1' }
      ];
  const selectedExists = optionProducts.some((product) => product.productId === selectedStandaloneProductId);
  const options = [
    ...(!selectedExists && selectedStandaloneProductId ? [{ productId: selectedStandaloneProductId, displayName: selectedStandaloneProductId, mode: 'standalone', serviceVip: null }] : []),
    ...optionProducts
  ];
  return options.map((product) => {
    const label = `${launcherProductDisplayName(product.productId, product)} / ${product.serviceVip || 'new standalone'}`;
    return `<option value="${escapeHtml(product.productId)}" ${product.productId === selectedStandaloneProductId ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  }).join('');
}

function desiredRelayProductNetwork(draft) {
  const productId = normalizeStandaloneProductId(draft.productId);
  const mode = draft.mode === 'standalone' ? 'standalone' : 'embed';
  const secondOctet = normalizeProductSecondOctet(draft.productSecondOctet, defaultProductSecondOctet(productId, mode));
  const ranges = relayProductNetworkShape(secondOctet);
  const productIndex = productId === MX_H2I_PRODUCT_ID ? 0 : Math.max(0, Math.min(99, Number(secondOctet) - 90));
  const serviceHost = productId === MX_H2I_PRODUCT_ID ? 1 : Math.max(2, Math.min(254, 2 + productIndex));
  const materializedVip = `10.88.100.${serviceHost}`;
  const controlDefaults = standaloneControlDefaults(productId, materializedVip);
  return {
    productId,
    displayName: launcherProductDisplayName(productId, launcherProductById(productId)),
    mode,
    standaloneChannelProductId: productId,
    productIndex,
    serviceVip: materializedVip,
    ...controlDefaults,
    ...ranges,
    defaultDomesticSiteId: draft.siteId || 'domestic-main',
    updatePolicy: productId === MX_H2I_PRODUCT_ID || mode === 'embed' ? 'launcher-managed' : 'app-managed',
    requestedBy: 'desktop-admin',
    requestId: `desktop-product-network-${Date.now()}`
  };
}

function relayProductNeedsUpsert(product, desired) {
  if (!product) return true;
  return [
    'mode',
    'standaloneChannelProductId',
    'serviceVip',
    'internalControlIp',
    'domesticGatewayIp',
    'dnsServer',
    'userCidr',
    'feishuCidr',
    'anonymousCidr',
    'userLeaseStart',
    'userLeaseEnd',
    'feishuLeaseStart',
    'feishuLeaseEnd',
    'anonymousLeaseStart',
    'anonymousLeaseEnd',
    'defaultDomesticSiteId'
  ].some((field) => String(product[field] || '') !== String(desired[field] || ''));
}

function upsertLocalLauncherProduct(product) {
  if (!product?.productId) return;
  const existing = asArray(state.launcherProducts).filter((item) => item?.productId !== product.productId);
  state.launcherProducts = [product, ...existing]
    .sort((left, right) => String(left.mode || '').localeCompare(String(right.mode || ''))
      || Number(left.productIndex || 0) - Number(right.productIndex || 0)
      || String(left.productId || '').localeCompare(String(right.productId || '')));
  state.launcherProductsError = null;
}

async function ensureRelayProductNetwork(draft) {
  const desired = desiredRelayProductNetwork(draft);
  const current = launcherProductById(desired.productId);
  if (!relayProductNeedsUpsert(current, desired)) return current;
  const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(desired.productId)}`, {
    method: 'POST',
    body: desired
  });
  if (payload.product) upsertLocalLauncherProduct(payload.product);
  return payload.product || desired;
}

function upsertLocalLauncherLease(lease) {
  if (!lease?.leaseId) return;
  const existing = asArray(state.launcherLeases).filter((item) => item?.leaseId !== lease.leaseId);
  state.launcherLeases = [lease, ...existing];
  state.launcherLeasesError = null;
}

function bindRelayEnrollmentControls(root) {
  if (!root) return;
  for (const input of root.querySelectorAll('[data-relay-field]')) {
    input.addEventListener('input', () => relayEnrollmentDraftFromForm(root));
    input.addEventListener('change', () => relayEnrollmentDraftFromForm(root));
  }
  const enrollRelay = root.querySelector('[data-relay-enroll]');
  if (enrollRelay) enrollRelay.addEventListener('click', () => void enrollHomeRelayFromAdmin(root));
}

function launcherProductById(productId) {
  const normalized = String(productId || '').trim().toLowerCase();
  return asArray(state.launcherProducts).find((product) => product?.productId === normalized) || null;
}

function launcherNetworkStandaloneProducts() {
  const byId = new Map();
  for (const product of asArray(state.launcherProducts)) {
    const productId = String(product?.productId || '').trim().toLowerCase();
    if (!productId || productId === LAUNCHER_FOUNDATION_PRODUCT_ID || product?.mode !== 'standalone') continue;
    byId.set(productId, { ...product, productId });
  }
  return [...byId.values()].sort((left, right) => (
    left.productId === MX_H2I_PRODUCT_ID ? -1 : right.productId === MX_H2I_PRODUCT_ID ? 1 : 0
  ) || launcherProductDisplayName(left.productId, left).localeCompare(launcherProductDisplayName(right.productId, right)));
}

function launcherNetworkSelectedProductId() {
  const requested = String(state.launcherNetworkProductFilter || LAUNCHER_NETWORK_ALL_PRODUCTS).trim().toLowerCase();
  if (requested === LAUNCHER_NETWORK_ALL_PRODUCTS) return LAUNCHER_NETWORK_ALL_PRODUCTS;
  return launcherNetworkStandaloneProducts().some((product) => product.productId === requested)
    ? requested
    : LAUNCHER_NETWORK_ALL_PRODUCTS;
}

function launcherNetworkSelectedProduct() {
  const productId = launcherNetworkSelectedProductId();
  return productId === LAUNCHER_NETWORK_ALL_PRODUCTS ? null : launcherProductById(productId);
}

function launcherNetworkActiveLeases(productId = launcherNetworkSelectedProductId()) {
  const standaloneIds = new Set(launcherNetworkStandaloneProducts().map((product) => product.productId));
  return asArray(state.launcherLeases)
    .filter((lease) => standaloneIds.has(String(lease?.productId || '').trim().toLowerCase()))
    .filter((lease) => productId === LAUNCHER_NETWORK_ALL_PRODUCTS
      || String(lease?.productId || '').trim().toLowerCase() === productId)
    .filter((lease) => launcherLeaseIsActiveClientRecord(lease))
    .slice()
    .sort((left, right) => String(right.updatedAt || right.createdAt || '').localeCompare(String(left.updatedAt || left.createdAt || '')));
}

function launcherNetworkProductUserAccess(productId) {
  return state.launcherProductUserAccessByProduct?.[productId] || null;
}

function launcherNetworkProductUserAccessError(productId) {
  return state.launcherProductUserAccessErrors?.[productId] || null;
}

function launcherNetworkProductUserAccessLoading(productId) {
  return launcherProductUserAccessRequests.has(launcherProductUserAccessRequestKey(productId));
}

function fallbackLauncherProduct(productId) {
  if (productId === MX_H2I_PRODUCT_ID || productId === LAUNCHER_FOUNDATION_PRODUCT_ID) {
    return {
      productId,
      displayName: productId === LAUNCHER_FOUNDATION_PRODUCT_ID ? 'Launcher Foundation' : 'MX-H2I',
      mode: 'standalone',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      serviceVip: '10.88.100.1',
      internalControlIp: MX_INTERNAL_DNS_IP,
      domesticGatewayIp: MX_DOMESTIC_RELAY_IP,
      dnsServer: MX_DOMESTIC_RELAY_IP,
      userLeaseStart: '10.89.0.1',
      userLeaseEnd: '10.89.49.254',
      feishuLeaseStart: '10.89.50.1',
      feishuLeaseEnd: '10.89.99.254',
      anonymousLeaseStart: '10.89.100.1',
      anonymousLeaseEnd: '10.89.254.254',
      anonymousEnrollmentPolicy: 'enabled',
      anonymousUiVisibility: productId === MX_H2I_PRODUCT_ID ? 'advanced' : 'primary',
      defaultDomesticSiteId: 'domestic-main',
      updatePolicy: 'launcher-managed'
    };
  }
  if (productId === APP_CENTER_PRODUCT_ID) {
    return {
      productId,
      displayName: 'AppCenter',
      mode: 'embed',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      serviceVip: '10.88.100.9',
      internalControlIp: MX_INTERNAL_DNS_IP,
      domesticGatewayIp: MX_DOMESTIC_RELAY_IP,
      dnsServer: MX_DOMESTIC_RELAY_IP,
      userLeaseStart: '10.92.0.1',
      userLeaseEnd: '10.92.49.254',
      feishuLeaseStart: '10.92.50.1',
      feishuLeaseEnd: '10.92.99.254',
      anonymousLeaseStart: '10.92.100.1',
      anonymousLeaseEnd: '10.92.254.254',
      anonymousEnrollmentPolicy: 'enabled',
      anonymousUiVisibility: 'primary',
      defaultDomesticSiteId: 'domestic-main',
      updatePolicy: 'launcher-managed'
    };
  }
  if (productId === 'h2o') {
    return {
      productId: 'h2o',
      displayName: 'H2O',
      mode: 'embed',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      serviceVip: '10.88.100.10',
      internalControlIp: MX_INTERNAL_DNS_IP,
      domesticGatewayIp: MX_DOMESTIC_RELAY_IP,
      dnsServer: MX_DOMESTIC_RELAY_IP,
      userLeaseStart: '10.90.0.1',
      userLeaseEnd: '10.90.49.254',
      feishuLeaseStart: '10.90.50.1',
      feishuLeaseEnd: '10.90.99.254',
      anonymousLeaseStart: '10.90.100.1',
      anonymousLeaseEnd: '10.90.254.254',
      anonymousEnrollmentPolicy: 'enabled',
      anonymousUiVisibility: 'primary',
      defaultDomesticSiteId: 'domestic-main',
      updatePolicy: 'launcher-managed'
    };
  }
  return {
    productId,
    displayName: launcherProductDisplayName(productId, { displayName: productId }),
    mode: 'embed',
    standaloneChannelProductId: MX_H2I_PRODUCT_ID,
    serviceVip: '',
    internalControlIp: MX_INTERNAL_DNS_IP,
    domesticGatewayIp: MX_DOMESTIC_RELAY_IP,
    dnsServer: MX_DOMESTIC_RELAY_IP,
    userLeaseStart: '',
    userLeaseEnd: '',
    feishuLeaseStart: '',
    feishuLeaseEnd: '',
    anonymousLeaseStart: '',
    anonymousLeaseEnd: '',
    anonymousEnrollmentPolicy: 'enabled',
    anonymousUiVisibility: 'primary',
    defaultDomesticSiteId: 'domestic-main',
    updatePolicy: 'launcher-managed'
  };
}

function launcherProductNetwork(productId) {
  return launcherProductById(productId) || fallbackLauncherProduct(productId);
}

function standaloneChannelProductIdForProduct(product) {
  if (!product) return MX_H2I_PRODUCT_ID;
  if (product.mode === 'standalone') return normalizeStandaloneProductId(product.productId);
  return normalizeStandaloneProductId(product.standaloneChannelProductId || MX_H2I_PRODUCT_ID);
}

function standaloneChannelProductForProduct(product) {
  return launcherProductNetwork(standaloneChannelProductIdForProduct(product));
}

function launcherLeasesForProduct(productId) {
  const normalized = String(productId || '').trim().toLowerCase();
  return asArray(state.launcherLeases)
    .filter((lease) => lease?.productId === normalized)
    .slice()
    .sort((left, right) => String(right.updatedAt || right.createdAt || '').localeCompare(String(left.updatedAt || left.createdAt || '')));
}

function fallbackAppCenterApps() {
  return [
    {
      appId: MX_H2I_PRODUCT_ID,
      displayName: 'MX-H2I',
      builtin: true,
      systemOwned: true,
      enabled: true,
      packageName: '@qpjoy/mx-h2i-demo',
      version: '0.1.0',
      category: 'vpn',
      description: 'VPN product that owns the Launcher standalone channel and peer leases.',
      launcherMode: 'standalone',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      productNetworkId: MX_H2I_PRODUCT_ID,
      channels: ['shadow', 'beta', 'stable'],
      requiredCapabilities: ['launcher-network', 'launcher-standalone', 'wireguard-peer']
    },
    {
      appId: APP_CENTER_PRODUCT_ID,
      displayName: 'AppCenter',
      builtin: true,
      systemOwned: true,
      enabled: true,
      packageName: '@qpjoy/electron-launcher-appcenter',
      version: '0.1.0',
      category: 'platform',
      description: 'Application catalog and runtime access surface embedded through MX-H2I.',
      launcherMode: 'embed',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      productNetworkId: APP_CENTER_PRODUCT_ID,
      channels: ['shadow', 'beta', 'stable'],
      requiredCapabilities: ['app-center-runtime', 'launcher-embed-sdk']
    },
    {
      appId: 'h2o',
      displayName: 'H2O',
      builtin: true,
      systemOwned: true,
      enabled: true,
      packageName: '@qpjoy/electron-launcher-app-h2o',
      version: '0.1.0',
      category: 'network',
      description: 'Network, split DNS, PAC, and Internal service access through MX-H2I.',
      launcherMode: 'embed',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      productNetworkId: 'h2o',
      channels: ['shadow', 'beta', 'stable'],
      requiredCapabilities: ['launcher-network', 'launcher-embed-sdk', 'app-center-runtime']
    },
    {
      appId: MX_INSIGHT_HUB_APP_ID,
      displayName: 'MX Insight Hub',
      builtin: true,
      systemOwned: true,
      enabled: true,
      packageName: '@qpjoy/mx-insight-hub',
      version: '0.1.0',
      category: 'data-intelligence',
      description: 'Governed data API, tenant, API key, quota, usage, and Data Agent control plane.',
      launcherMode: 'embed',
      standaloneChannelProductId: MX_H2I_PRODUCT_ID,
      productNetworkId: MX_INSIGHT_HUB_APP_ID,
      channels: ['shadow', 'beta', 'stable'],
      entrypoints: {},
      requiredCapabilities: ['launcher-embed-sdk', 'app-center-runtime', 'data-api-gateway']
    }
  ];
}

function orderedAppCenterApps() {
  const byId = new Map(fallbackAppCenterApps().map((app) => [app.appId, app]));
  for (const app of asArray(state.appCenterApps)) {
    if (app?.appId) byId.set(app.appId, { ...byId.get(app.appId), ...app });
  }
  const apps = [...byId.values()];
  const order = new Map([[MX_H2I_PRODUCT_ID, 0], [APP_CENTER_PRODUCT_ID, 1], ['h2o', 2], [MX_INSIGHT_HUB_APP_ID, 3]]);
  return apps
    .slice()
    .sort((left, right) => (order.get(left.appId) ?? 50) - (order.get(right.appId) ?? 50)
      || String(left.displayName || left.appId || '').localeCompare(String(right.displayName || right.appId || '')));
}

function appCenterAppById(appId) {
  const normalized = normalizeLauncherProductId(appId);
  return orderedAppCenterApps().find((app) => app?.appId === normalized) || null;
}

function activeAppCenterApp() {
  return appCenterAppById(state.activeAppNode) || appCenterAppById(MX_H2I_PRODUCT_ID) || fallbackAppCenterApps()[0];
}

function launcherModeForApp(app) {
  if (app?.launcherMode === 'standalone') return 'standalone';
  if (app?.launcherMode === 'embed') return 'embed';
  const product = launcherProductNetwork(app?.productNetworkId || app?.appId || MX_H2I_PRODUCT_ID);
  return product.mode === 'standalone' ? 'standalone' : 'embed';
}

function productNetworkIdForApp(app) {
  return normalizeLauncherProductId(app?.productNetworkId || app?.appId || MX_H2I_PRODUCT_ID);
}

function standaloneChannelIdForApp(app) {
  if (launcherModeForApp(app) === 'standalone') return productNetworkIdForApp(app);
  return normalizeStandaloneProductId(app?.standaloneChannelProductId || MX_H2I_PRODUCT_ID);
}

function appStatusLabel(app) {
  if (app?.enabled === false) return 'Disabled';
  return app?.builtin || app?.systemOwned ? 'System' : 'Custom';
}

function appNavShortLabel(app) {
  const name = String(app?.displayName || app?.appId || '').trim();
  if (!name) return 'APP';
  if (app.appId === MX_H2I_PRODUCT_ID) return 'H2I';
  if (app.appId === APP_CENTER_PRODUCT_ID) return 'App';
  if (app.appId === 'h2o') return 'H2O';
  return name.replace(/^mx[-_\s]*/i, '').slice(0, 3).toUpperCase();
}

function appNavSubtitle(app) {
  const mode = launcherModeForApp(app);
  if (mode === 'standalone') {
    return app.appId === MX_H2I_PRODUCT_ID ? 'VPN / standalone launcher' : 'standalone launcher';
  }
  const channelId = standaloneChannelIdForApp(app);
  return `embed via ${launcherProductDisplayName(channelId, launcherProductNetwork(channelId))}`;
}

function groupedAppNavItems() {
  const apps = orderedAppCenterApps();
  const groups = [];
  const groupsById = new Map();
  for (const app of apps) {
    if (launcherModeForApp(app) !== 'standalone') continue;
    const productId = productNetworkIdForApp(app);
    const group = { app, embeds: [] };
    groups.push(group);
    groupsById.set(productId, group);
  }
  for (const app of apps) {
    if (launcherModeForApp(app) === 'standalone') continue;
    const channelId = standaloneChannelIdForApp(app);
    const group = groupsById.get(channelId) || groupsById.get(MX_H2I_PRODUCT_ID);
    if (group) group.embeds.push(app);
  }
  return groups.length ? groups : [{ app: fallbackAppCenterApps()[0], embeds: apps.filter((app) => launcherModeForApp(app) !== 'standalone') }];
}

function renderAppNavButton(app, level) {
  const appId = normalizeLauncherProductId(app?.appId || MX_H2I_PRODUCT_ID);
  const active = state.activeView === 'app-center'
    && state.activeAppNode === appId
    && (appId !== MX_H2I_PRODUCT_ID || state.mxH2iSurface === 'product');
  return `
    <button
      class="nav-tab app-nav-item app-nav-level-${escapeHtml(String(level))} ${active ? 'is-active' : ''}"
      type="button"
      data-view="app-center"
      data-app-node="${escapeHtml(appId)}"
      data-app-surface="product"
      data-short="${escapeHtml(appNavShortLabel(app))}"
    >
      <strong>${escapeHtml(app?.displayName || launcherProductDisplayName(appId, null))}</strong>
      <span>${escapeHtml(appNavSubtitle(app))}</span>
    </button>
  `;
}

function renderAppNav() {
  if (!appNavToggle || !appNavTree) return;
  const appGroup = appNavToggle.closest('.nav-group');
  appNavToggle.setAttribute('aria-expanded', state.appNavCollapsed ? 'false' : 'true');
  const icon = appNavToggle.querySelector('b');
  if (icon) icon.textContent = state.appNavCollapsed ? '⌄' : '⌃';
  appNavTree.hidden = state.appNavCollapsed && !state.sidebarCollapsed;
  appNavTree.innerHTML = groupedAppNavItems().map((group) => `
    <div class="app-nav-channel">
      ${renderAppNavButton(group.app, 2)}
      ${group.embeds.length ? `
        <div class="app-nav-embeds" aria-label="${escapeHtml(group.app.displayName || group.app.appId)} embed apps">
          ${group.embeds.map((app) => renderAppNavButton(app, 3)).join('')}
        </div>
      ` : ''}
    </div>
  `).join('');
  refreshNavTabs();
  if (appGroup) {
    appGroup.classList.toggle('is-active', state.activeView === 'app-center' && state.mxH2iSurface !== 'dashboard');
    appGroup.classList.toggle('is-group-collapsed', state.appNavCollapsed && !state.sidebarCollapsed);
  }
  renderPrimaryNav();
}

function renderAppCenterShell() {
  const app = activeAppCenterApp();
  const mode = launcherModeForApp(app);
  const channelId = standaloneChannelIdForApp(app);
  const isMxH2iDashboard = app?.appId === MX_H2I_PRODUCT_ID && state.mxH2iSurface === 'dashboard';
  if (appCenterHeading) {
    appCenterHeading.textContent = isMxH2iDashboard
      ? 'Launcher Network'
      : app.displayName || launcherProductDisplayName(app.appId, null);
  }
  if (appCenterSubtitle) {
    appCenterSubtitle.textContent = isMxH2iDashboard
      ? '按 standalone ProductNetwork 查看 lease、VIP、三维拓扑与产品级准入。'
      : mode === 'standalone'
      ? 'VPN product / launcher standalone channel.'
      : `${launcherProductDisplayName(app.appId, null)} embeds launcher and uses ${launcherProductDisplayName(channelId, launcherProductNetwork(channelId))}.`;
  }
  if (launcherFoundationOverview) launcherFoundationOverview.hidden = isMxH2iDashboard;
  if (appProductsPanel) appProductsPanel.hidden = isMxH2iDashboard;
  renderLauncherFoundationOverview();
  renderAppCatalogPanel();
  renderSelectedAppDetail();
  renderAppNav();
  renderWorkbench();
  renderWorkspaceTopbar();
}

function filteredAppCenterApps() {
  const query = String(state.appCatalogFilter || '').trim().toLowerCase();
  const mode = state.appCatalogModeFilter || 'all';
  return orderedAppCenterApps()
    .filter((app) => {
      const appMode = launcherModeForApp(app);
      if (mode !== 'all' && appMode !== mode) return false;
      if (!query) return true;
      return [
        app.appId,
        app.displayName,
        app.category,
        app.description,
        appMode,
        standaloneChannelIdForApp(app)
      ].some((value) => String(value || '').toLowerCase().includes(query));
    });
}

function renderAppCenterRegistryRefreshError() {
  const errors = [state.appCenterAppsError, state.launcherProductsError].filter(Boolean);
  if (!errors.length) return '';
  const snapshotHint = state.workbenchCatalogLoadedAt
    ? '保留上次成功读取的目录和产品配置；当前显示可能不是最新状态。'
    : '尚未完整读取应用目录和产品配置，请重试。';
  return `<div class="feedback error" role="status">
    <span>目录或产品配置刷新失败。${escapeHtml(snapshotHint)} ${escapeHtml([...new Set(errors)].join(' / '))}</span>
    <button class="secondary-button" type="button" data-app-registry-refresh>重试刷新目录</button>
  </div>`;
}

function bindAppCenterRegistryRefreshControls(root) {
  for (const button of root.querySelectorAll('[data-app-registry-refresh]')) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await refreshAppCenterNetwork();
      } finally {
        button.disabled = false;
      }
    });
  }
}

function renderAppCatalogPanel() {
  if (!appProductsPanel) return;
  const apps = filteredAppCenterApps();
  const selectedId = activeAppCenterApp()?.appId || MX_H2I_PRODUCT_ID;
  appProductsPanel.innerHTML = `
    <section class="app-catalog-card">
      <div class="app-catalog-toolbar">
        <div>
          <span class="site-kind">Applications</span>
          <strong>Launcher app registry</strong>
        </div>
        <div class="app-catalog-controls">
          <input data-app-filter="search" value="${escapeHtml(state.appCatalogFilter || '')}" placeholder="Search app..." />
          <select data-app-filter="mode">
            <option value="all" ${state.appCatalogModeFilter === 'all' ? 'selected' : ''}>All modes</option>
            <option value="standalone" ${state.appCatalogModeFilter === 'standalone' ? 'selected' : ''}>Standalone</option>
            <option value="embed" ${state.appCatalogModeFilter === 'embed' ? 'selected' : ''}>Embed</option>
          </select>
          <button class="primary-button" type="button" data-app-new>New App</button>
        </div>
      </div>
      ${renderAppCenterRegistryRefreshError()}
      ${state.appCatalogFeedback ? `<div class="feedback ${escapeHtml(state.appCatalogFeedback.kind || 'info')}">${escapeHtml(state.appCatalogFeedback.message || '')}</div>` : ''}
      <div class="app-table" role="table" aria-label="Launcher applications">
        <div class="app-table-row is-header" role="row">
          <span>App</span>
          <span>Launcher Mode</span>
          <span>Channel</span>
          <span>Network Scope</span>
          <span>Version</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        ${apps.map((app) => renderAppCatalogRow(app, selectedId)).join('') || '<div class="empty-state">No apps match the current filters.</div>'}
      </div>
    </section>
  `;
  bindAppCatalogControls();
  renderAppEditorDrawer();
}

function renderAppCatalogRow(app, selectedId) {
  const mode = launcherModeForApp(app);
  const channelId = standaloneChannelIdForApp(app);
  const productId = productNetworkIdForApp(app);
  const product = launcherProductNetwork(productId);
  const network = appCatalogNetworkSummary(app, product, channelId, mode);
  const isSystem = app?.builtin || app?.systemOwned;
  const accessLabel = app?.accessPolicy?.defaultDecision || 'private';
  return `
    <article class="app-table-row ${app.appId === selectedId ? 'is-selected' : ''}" role="row" tabindex="0" data-app-select="${escapeHtml(app.appId)}">
      <span>
        <strong>${escapeHtml(app.displayName || app.appId)}</strong>
        <small>${escapeHtml(app.packageName || app.category || app.appId)}</small>
      </span>
      <span><b>${escapeHtml(mode)}</b><small>${mode === 'standalone' ? 'owns launcher channel' : 'uses launcher context'}</small></span>
      <span>${escapeHtml(mode === 'standalone' ? 'self' : launcherProductDisplayName(channelId, launcherProductNetwork(channelId)))}</span>
      <span><b>${escapeHtml(network.primary)}</b><small>${escapeHtml(network.detail)}</small></span>
      <span>${escapeHtml(app.version || '-')}</span>
      <span><mark data-kind="${escapeHtml(app.enabled === false ? 'muted' : isSystem ? 'system' : 'custom')}">${escapeHtml(appStatusLabel(app))}</mark><small>${escapeHtml(accessLabel)}</small></span>
      <span class="app-table-actions">
        <button class="secondary-button" type="button" data-app-edit="${escapeHtml(app.appId)}">Edit</button>
        <button class="secondary-button" type="button" data-app-delete="${escapeHtml(app.appId)}" ${isSystem ? 'disabled title="System app"' : ''}>${isSystem ? 'System' : 'Delete'}</button>
      </span>
    </article>
  `;
}

function appCatalogNetworkSummary(app, product, channelId, mode) {
  if (mode === 'standalone') {
    return {
      primary: product?.serviceVip || '-',
      detail: 'owner / peer leases'
    };
  }
  return {
    primary: 'broker-session',
    detail: `via ${launcherProductDisplayName(channelId, launcherProductNetwork(channelId))}`
  };
}

function appCatalogEditorDraft() {
  if (!state.appCatalogEditor) return null;
  if (!state.appCatalogEditor.draft) {
    state.appCatalogEditor.draft = createAppCatalogEditorDraft(state.appCatalogEditor.mode, state.appCatalogEditor.appId);
  }
  return state.appCatalogEditor.draft;
}

function createAppCatalogEditorDraft(mode = 'create', appId = '') {
  const editing = mode === 'edit';
  const app = editing ? appCenterAppById(appId) : null;
  const normalizedAppId = editing ? cleanLauncherProductId(app?.appId || appId) : '';
  const appMode = editing && app ? launcherModeForApp(app) : 'standalone';
  const productId = editing && app ? productNetworkIdForApp(app) : normalizedAppId;
  const product = launcherProductNetworkForDefault(productId);
  const productSecondOctet = productSecondOctetFromProduct(product)
    || nextAvailableProductSecondOctet(normalizedAppId || null, appMode);
  const existingDnsRoute = editing ? launcherAppExistingDnsRoute(normalizedAppId) : null;
  const onboardingTemplate = editing ? inferLauncherAppTemplate(app) : 'standalone-service';
  const accessPolicy = app?.accessPolicy || {};
  const draft = {
    appId: normalizedAppId,
    displayName: app?.displayName || '',
    packageName: app?.packageName || '',
    category: app?.category || 'custom',
    version: app?.version || '0.1.0',
    description: app?.description || '',
    onboardingTemplate,
    launcherMode: appMode,
    standaloneChannelProductId: appMode === 'standalone'
      ? normalizedAppId || MX_H2I_PRODUCT_ID
      : standaloneChannelIdForApp(app || { standaloneChannelProductId: MX_H2I_PRODUCT_ID }),
    productSecondOctet,
    enabled: app?.enabled === false ? false : true,
    builtin: app?.builtin === true,
    systemOwned: app?.systemOwned === true,
    channels: asArray(app?.channels).length ? app.channels : ['shadow', 'beta', 'stable'],
    permissions: asArray(app?.permissions),
    requiredCapabilities: asArray(app?.requiredCapabilities),
    accessDefaultDecision: accessPolicy.defaultDecision || (app?.appId === MX_H2I_PRODUCT_ID || app?.appId === APP_CENTER_PRODUCT_ID ? 'public' : 'private'),
    accessAllowAdmin: accessPolicy.allowAdmin === false ? false : true,
    accessRequirePermissionGrant: accessPolicy.requirePermissionGrant === true || app?.appId === 'h2o',
    accessAllowRoles: textFromStringList(accessPolicy.allowRoles),
    accessAllowUserIds: textFromStringList(accessPolicy.allowUserIds),
    accessAllowOrgIds: textFromStringList(accessPolicy.allowOrgIds),
    accessAllowRegisteredByAppIds: textFromStringList(accessPolicy.allowRegisteredByAppIds || (app?.appId === 'h2o' ? [MX_H2I_PRODUCT_ID] : [])),
    accessAllowHomeAppIds: textFromStringList(accessPolicy.allowHomeAppIds || (app?.appId === 'h2o' ? [MX_H2I_PRODUCT_ID] : [])),
    updatePolicy: app?.updatePolicy || (appMode === 'standalone' ? 'app-managed' : 'launcher-managed'),
    dnsRouteEnabled: editing ? !!existingDnsRoute : true,
    dnsRouteId: existingDnsRoute?.routeId || launcherAppDnsRouteId(launcherAppDefaultDnsHost(normalizedAppId)),
    dnsHost: existingDnsRoute?.host || launcherAppDefaultDnsHost(normalizedAppId),
    dnsTarget: existingDnsRoute?.dnsTarget || materializedVipForStandaloneDraft({
      launcherMode: appMode,
      standaloneChannelProductId: appMode === 'standalone'
        ? normalizedAppId || MX_H2I_PRODUCT_ID
        : standaloneChannelIdForApp(app || { standaloneChannelProductId: MX_H2I_PRODUCT_ID }),
      productSecondOctet
    }, normalizedAppId),
    dnsTargetUrl: existingDnsRoute?.targetUrl || launcherAppDefaultUpstreamUrl(onboardingTemplate),
    dnsRouteTlsMode: existingDnsRoute?.tlsMode || 'internal',
    dnsRouteAuthRequired: existingDnsRoute?.authRequired === false ? false : true
  };
  return applyLauncherAppTemplateToDraft(draft, onboardingTemplate, { refreshDns: !existingDnsRoute && !editing });
}

function launcherAppDefaultDescription(draft) {
  const name = draft.displayName || draft.appId || 'Launcher app';
  if (draft.launcherMode === 'standalone') {
    return `${name} owns a Launcher standalone channel and can receive Internal network leases.`;
  }
  const channel = launcherProductDisplayName(normalizeStandaloneProductId(draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID), null);
  return `${name} runs through the ${channel} Launcher channel without owning another local tunnel.`;
}

function uniqueStringList(values) {
  return Array.from(new Set(asArray(values).map((value) => String(value || '').trim()).filter(Boolean)));
}

function stringListFromText(value) {
  return Array.from(new Set(String(value || '').split(/[,;\n]/).map((item) => item.trim()).filter(Boolean)));
}

function textFromStringList(values) {
  return uniqueStringList(values).join(', ');
}

function launcherAppKnownCapability(value) {
  return [
    'launcher-network',
    'launcher-standalone',
    'launcher-embed-sdk',
    'wireguard-peer',
    'app-center-runtime'
  ].includes(value);
}

function launcherAppCategoryWantsRuntime(category) {
  return ['platform', 'network'].includes(String(category || '').trim().toLowerCase());
}

function launcherAppEffectiveCapabilities(draft) {
  const appId = cleanLauncherProductId(draft.appId);
  const mode = draft.launcherMode === 'standalone' ? 'standalone' : 'embed';
  const existing = uniqueStringList(draft.requiredCapabilities);
  const generated = appId === APP_CENTER_PRODUCT_ID
    ? ['app-center-runtime', 'launcher-embed-sdk']
    : mode === 'standalone'
      ? ['launcher-network', 'launcher-standalone']
      : ['launcher-network', 'launcher-embed-sdk'];
  if (mode === 'standalone' && (draft.category === 'vpn' || existing.includes('wireguard-peer'))) {
    generated.push('wireguard-peer');
  }
  if (appId !== APP_CENTER_PRODUCT_ID && (launcherAppCategoryWantsRuntime(draft.category) || existing.includes('app-center-runtime'))) {
    generated.push('app-center-runtime');
  }
  return uniqueStringList([
    ...generated,
    ...existing.filter((capability) => !launcherAppKnownCapability(capability))
  ]);
}

function launcherAppKnownPermission(value) {
  return [
    'auth.read',
    'network.tun.request',
    'network.wg.peer',
    'network.dns.policy',
    'observability.write',
    'appcenter.read',
    'permission.request'
  ].includes(value);
}

function launcherAppEffectivePermissions(draft) {
  const mode = draft.launcherMode === 'standalone' ? 'standalone' : 'embed';
  const existing = uniqueStringList(draft.permissions);
  const generated = ['auth.read'];
  if (mode === 'standalone') {
    generated.push('network.tun.request', 'network.dns.policy', 'observability.write');
    if (draft.category === 'vpn' || existing.includes('network.wg.peer')) generated.push('network.wg.peer');
  } else {
    generated.push('appcenter.read', 'permission.request', 'observability.write');
    if (draft.category === 'network' || existing.includes('network.dns.policy')) generated.push('network.dns.policy');
  }
  return uniqueStringList([
    ...generated,
    ...existing.filter((permission) => !launcherAppKnownPermission(permission))
  ]);
}

function launcherAppEffectiveUpdatePolicy(draft) {
  const existing = String(draft.updatePolicy || '').trim();
  if (['platform-critical', 'platform-ui', 'app-managed', 'mandatory-app', 'config-snapshot'].includes(existing)) return existing;
  if (draft.appId === MX_H2I_PRODUCT_ID) return 'mandatory-app';
  if (draft.launcherMode !== 'standalone') return 'platform-ui';
  return 'app-managed';
}

function launcherProductEffectiveUpdatePolicy(draft) {
  if (draft.appId === MX_H2I_PRODUCT_ID || draft.launcherMode !== 'standalone') return 'launcher-managed';
  return 'app-managed';
}

function launcherAppCapabilityHint(capability) {
  const hints = {
    'launcher-network': '允许 SDK/客户端向 Launcher Network 申请 lease。',
    'launcher-standalone': '该应用拥有 standalone channel，可成为 TUN/WG/DNS owner。',
    'launcher-embed-sdk': '该应用复用已有 standalone channel，不新增本机网络 owner。',
    'wireguard-peer': 'VPN 类应用可创建 WireGuard peer 和相关诊断。',
    'app-center-runtime': '可被 AppCenter/runtime 容器加载并走统一权限、发版链路。'
  };
  return hints[capability] || '保留已有自定义能力，不由本页自动解释。';
}

function launcherAppPermissionHint(permission) {
  const hints = {
    'auth.read': '读取登录态和基础身份。',
    'network.tun.request': '向本机网络层申请 TUN/WG 上下文。',
    'network.wg.peer': '创建或更新 WireGuard peer。',
    'network.dns.policy': '使用 split DNS / PAC / resolver 策略。',
    'observability.write': '写入运行诊断和审计证据。',
    'appcenter.read': '读取 AppCenter 应用和发布信息。',
    'permission.request': '通过 SDK Gateway 发起权限请求。'
  };
  return hints[permission] || '保留已有自定义权限。';
}

function openAppCatalogEditor(mode = 'create', appId = '') {
  state.appCatalogEditor = {
    mode,
    appId: cleanLauncherProductId(appId),
    draft: createAppCatalogEditorDraft(mode, appId)
  };
  state.appCatalogFeedback = null;
  renderAppCenterShell();
  requestAnimationFrame(() => {
    const firstField = appEditorDrawer?.querySelector('[data-app-field="appId"]:not([readonly]), [data-app-field="displayName"]');
    firstField?.focus?.();
  });
  void hydrateAppCatalogEditorDefaultsFromServer({ forceIdentity: mode !== 'edit' });
}

function closeAppCatalogEditor() {
  state.appCatalogEditor = null;
  state.appCatalogBusy = false;
  if (appEditorBackdrop) appEditorBackdrop.hidden = true;
  if (appEditorDrawer) {
    appEditorDrawer.hidden = true;
    appEditorDrawer.innerHTML = '';
  }
}

function renderAppEditorDrawer() {
  if (!appEditorBackdrop || !appEditorDrawer) return;
  const draft = appCatalogEditorDraft();
  if (!draft) {
    appEditorBackdrop.hidden = true;
    appEditorDrawer.hidden = true;
    appEditorDrawer.innerHTML = '';
    return;
  }
  const creating = state.appCatalogEditor?.mode !== 'edit';
  const mode = draft.launcherMode === 'standalone' ? 'standalone' : 'embed';
  const appId = cleanLauncherProductId(draft.appId);
  const title = creating ? 'New Launcher App' : `Edit ${draft.displayName || draft.appId}`;
  const draftForPlan = { ...draft, appId, launcherMode: mode };
  const descriptionValue = draft.description || launcherAppDefaultDescription(draftForPlan);
  const capabilities = launcherAppEffectiveCapabilities(draftForPlan);
  const permissions = launcherAppEffectivePermissions(draftForPlan);
  const systemCopy = draft.builtin || draft.systemOwned
    ? '系统预置应用不能删除；这里负责查看或校准它的网络、权限和发布策略。'
    : '选择应用身份和 Launcher 模式后，系统会自动生成网络注册、SDK 接入门槛、权限和发布默认值。';
  const conflict = mode === 'standalone'
    ? productNetworkSecondOctetConflict(draft.productSecondOctet, appId || null)
    : null;
  appEditorBackdrop.hidden = false;
  appEditorDrawer.hidden = false;
  appEditorDrawer.innerHTML = `
    <form class="app-editor-form" data-app-editor>
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">Launcher App</span>
          <h2 id="app-editor-title">${escapeHtml(title)}</h2>
          <p>${escapeHtml(systemCopy)}</p>
        </div>
        <button class="icon-button app-drawer-close" type="button" data-app-editor-close aria-label="Close app editor">×</button>
      </header>

      <div class="app-drawer-scroll">
        ${renderAppEditorDecisionPath(draftForPlan, conflict)}

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>00</span>
            <strong>Onboarding template</strong>
          </div>
          <p class="app-section-copy">模板只负责填默认值；保存时仍会落到 AppCenter、ProductNetwork 和 DNS Routes 三个正式注册表。</p>
          ${state.appOnboardingTemplatesError ? `<div class="feedback error">${escapeHtml(state.appOnboardingTemplatesError)}</div>` : ''}
          ${renderAppOnboardingTemplateSection(draftForPlan)}
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>01</span>
            <strong>Basic identity</strong>
          </div>
          <p class="app-section-copy">App ID 是客户端 SDK、AppCenter 注册表和 ProductNetwork 的共同主键。新建时先填名称也可以，系统会尝试联动生成 ID。</p>
          <div class="app-editor-grid">
            <label class="app-form-field">
              <span>App ID</span>
              <input data-app-field="appId" value="${escapeHtml(draft.appId || '')}" ${creating ? '' : 'readonly'} placeholder="my-app" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Name</span>
              <input data-app-field="displayName" value="${escapeHtml(draft.displayName || '')}" placeholder="My App" autocomplete="off" />
            </label>
            <label class="app-form-field app-form-wide">
              <span>Package</span>
              <input data-app-field="packageName" value="${escapeHtml(draft.packageName || '')}" placeholder="@qpjoy/electron-launcher-app-my-app" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Category</span>
              <select data-app-field="category">
                ${renderAppCategoryOptions(draft.category || 'custom')}
              </select>
            </label>
            <label class="app-form-field">
              <span>Version</span>
              <input data-app-field="version" value="${escapeHtml(draft.version || '0.1.0')}" placeholder="0.1.0" autocomplete="off" />
            </label>
            <label class="app-form-field app-form-wide">
              <span>Description</span>
              <textarea data-app-field="description" rows="3" placeholder="Generated from launcher mode.">${escapeHtml(descriptionValue)}</textarea>
            </label>
          </div>
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>02</span>
            <strong>Launcher mode</strong>
          </div>
          <p class="app-section-copy">Standalone 会创建独立 ProductNetwork，可分配客户端 IP；Embed 只绑定已有 standalone channel，不新增本机 TUN/WG/DNS owner。</p>
          <div class="app-mode-selector" role="radiogroup" aria-label="Launcher mode">
            ${renderAppModeChoice('standalone', mode, 'standalone', 'Owns a Launcher network channel and can receive leases.')}
            ${renderAppModeChoice('embed', mode, 'embed', 'Uses a selected standalone channel without another TUN/WG/DNS owner.')}
          </div>
          ${mode === 'standalone' ? renderAppStandaloneNetworkSection(draft, conflict) : renderAppEmbedNetworkSection(draft)}
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>03</span>
            <strong>DNS and gateway</strong>
          </div>
          <p class="app-section-copy">DNS target 写入 CoreDNS A 记录；Upstream URL 写入 Internal gateway 反代策略。端口只在 upstream 保留。</p>
          ${renderAppDnsRouteSection(draftForPlan)}
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>04</span>
            <strong>Entitlement plan</strong>
          </div>
          <p class="app-section-copy">生产环境客户端必须命中这里的 AppCenter 注册和 ProductNetwork 绑定。SDK test mode 只在服务端显式开启时放行，不写入正式能力。</p>
          ${renderAppEntitlementPlan(draftForPlan, capabilities, permissions)}
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>05</span>
            <strong>Access policy</strong>
          </div>
          ${renderAppAccessPolicySection(draftForPlan)}
        </section>

        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>06</span>
            <strong>Runtime defaults</strong>
          </div>
          <label class="app-check-row">
            <input data-app-field="enabled" type="checkbox" ${draft.enabled === false ? '' : 'checked'} />
            <span aria-hidden="true"></span>
            <strong>Enabled for Launcher clients</strong>
          </label>
          ${renderAppRuntimeDefaults(draftForPlan)}
          <details class="app-advanced-defaults">
            <summary>Advanced defaults</summary>
            <div class="app-network-facts">
              <span><strong>release</strong><small>shadow / beta / stable</small></span>
              <span><strong>policy</strong><small>${mode === 'standalone' ? 'app-managed network' : 'launcher embed context'}</small></span>
              <span><strong>domestic</strong><small>domestic-main</small></span>
              <span><strong>identity</strong><small>anonymous + login leases</small></span>
            </div>
          </details>
        </section>

        ${state.appCatalogFeedback ? `<div class="feedback ${escapeHtml(state.appCatalogFeedback.kind || 'info')}">${escapeHtml(state.appCatalogFeedback.message || '')}</div>` : ''}
      </div>

      <footer class="app-drawer-actions">
        <button class="secondary-button" type="button" data-app-editor-cancel>Cancel</button>
        <button class="primary-button" type="submit" ${state.appCatalogBusy || (mode === 'standalone' && !!conflict) ? 'disabled' : ''}>${state.appCatalogBusy ? 'Saving...' : 'Save App'}</button>
      </footer>
    </form>
  `;
  bindAppEditorDrawerControls();
}

function renderAppEditorDecisionPath(draft, conflict) {
  const mode = draft.launcherMode === 'standalone' ? 'standalone' : 'embed';
  const appId = cleanLauncherProductId(draft.appId);
  const productId = appId || 'auto-after-save';
  const channelId = mode === 'standalone'
    ? productId
    : normalizeStandaloneProductId(draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID);
  const steps = [
    ['注册 AppCenter', productId, '保存应用身份、版本、类别和可见状态。'],
    ['选择网络模式', mode, mode === 'standalone' ? '创建独立 ProductNetwork 和客户端 IP 池。' : `复用 ${launcherProductDisplayName(channelId, launcherProductNetwork(channelId))} 通道。`],
    ['写入接入门槛', conflict ? 'blocked' : 'ready', conflict ? `10.${draft.productSecondOctet}.* 已被占用，保存前需要换段。` : 'SDK enroll 会校验 appId、productId、mode 和能力。'],
    ['客户端结果', mode === 'standalone' ? 'own lease' : 'shared lease', mode === 'standalone' ? '该应用可以独立发放 Internal 网络 lease。' : '该应用随所选 channel 的网络上下文运行。']
  ];
  return `
    <section class="app-decision-path" aria-label="Launcher app onboarding path">
      ${steps.map(([label, value, detail], index) => `
        <article data-state="${escapeHtml(value === 'blocked' ? 'blocked' : 'ready')}">
          <span>${escapeHtml(String(index + 1).padStart(2, '0'))}</span>
          <strong>${escapeHtml(label)}</strong>
          <b>${escapeHtml(value)}</b>
          <small>${escapeHtml(detail)}</small>
        </article>
      `).join('')}
    </section>
  `;
}

function renderAppOnboardingTemplateSection(draft) {
  const template = launcherAppTemplateById(draft.onboardingTemplate || 'standalone-service');
  return `
    <div class="app-template-panel">
      <label class="app-form-field">
        <span>Application type</span>
        <select data-app-field="onboardingTemplate">
          ${launcherAppTemplateDefinitions().map((item) => `
            <option value="${escapeHtml(item.templateId)}" ${item.templateId === template.templateId ? 'selected' : ''}>${escapeHtml(item.label)}</option>
          `).join('')}
        </select>
      </label>
      <div class="app-template-preview">
        <strong>${escapeHtml(template.label)}</strong>
        <span>${escapeHtml(template.detail)}</span>
        <small>${escapeHtml(template.templateId === 'custom' ? '后续可由 SDK manifest 或 k8s admin 回填字段。' : '可以继续编辑名称、域名和 upstream；能力和权限由系统推导。')}</small>
      </div>
    </div>
  `;
}

function renderAppAccessPolicySection(draft) {
  const decision = ['public', 'authenticated', 'private'].includes(draft.accessDefaultDecision)
    ? draft.accessDefaultDecision
    : 'private';
  return `
    <p class="app-section-copy">Public 应用所有用户可见；Authenticated 需要登录；Private 只允许命中角色、用户、注册来源、Home App 或已有授权的用户。</p>
    <div class="app-editor-grid">
      <label class="app-form-field">
        <span>Default Decision</span>
        <select data-app-field="accessDefaultDecision">
          <option value="public" ${decision === 'public' ? 'selected' : ''}>Public</option>
          <option value="authenticated" ${decision === 'authenticated' ? 'selected' : ''}>Authenticated</option>
          <option value="private" ${decision === 'private' ? 'selected' : ''}>Private</option>
        </select>
      </label>
      <label class="app-check-row">
        <input data-app-field="accessAllowAdmin" type="checkbox" ${draft.accessAllowAdmin === false ? '' : 'checked'} />
        <span aria-hidden="true"></span>
        <strong>Admin can access</strong>
      </label>
      <label class="app-check-row">
        <input data-app-field="accessRequirePermissionGrant" type="checkbox" ${draft.accessRequirePermissionGrant ? 'checked' : ''} />
        <span aria-hidden="true"></span>
        <strong>Accept permission grants</strong>
      </label>
      <label class="app-form-field">
        <span>Allow Roles</span>
        <input data-app-field="accessAllowRoles" value="${escapeHtml(draft.accessAllowRoles || '')}" placeholder="mx-user, mx-admin" autocomplete="off" />
      </label>
      <label class="app-form-field">
        <span>Allow Users</span>
        <input data-app-field="accessAllowUserIds" value="${escapeHtml(draft.accessAllowUserIds || '')}" placeholder="usr_test, usr_operator" autocomplete="off" />
      </label>
      <label class="app-form-field">
        <span>Allow Orgs</span>
        <input data-app-field="accessAllowOrgIds" value="${escapeHtml(draft.accessAllowOrgIds || '')}" placeholder="org_default" autocomplete="off" />
      </label>
      <label class="app-form-field">
        <span>Registered By Apps</span>
        <input data-app-field="accessAllowRegisteredByAppIds" value="${escapeHtml(draft.accessAllowRegisteredByAppIds || '')}" placeholder="mx-h2i, luopan" autocomplete="off" />
      </label>
      <label class="app-form-field">
        <span>Home Apps</span>
        <input data-app-field="accessAllowHomeAppIds" value="${escapeHtml(draft.accessAllowHomeAppIds || '')}" placeholder="mx-h2i, luopan" autocomplete="off" />
      </label>
    </div>
  `;
}

function renderAppEntitlementPlan(draft, capabilities, permissions) {
  return `
    <div class="app-entitlement-plan">
      <article>
        <div>
          <strong>Required capabilities</strong>
          <small>客户端 enroll 的硬门槛，保存时写入 AppCenter app。</small>
        </div>
        <div class="app-generated-chips">
          ${capabilities.map((capability) => `
            <span title="${escapeHtml(launcherAppCapabilityHint(capability))}">${escapeHtml(capability)}</span>
          `).join('')}
        </div>
      </article>
      <article>
        <div>
          <strong>Permission defaults</strong>
          <small>权限中心的初始功能范围，后续由 manifest/RBAC 细化。</small>
        </div>
        <div class="app-generated-chips">
          ${permissions.map((permission) => `
            <span title="${escapeHtml(launcherAppPermissionHint(permission))}">${escapeHtml(permission)}</span>
          `).join('')}
        </div>
      </article>
      <article>
        <div>
          <strong>SDK gate</strong>
          <small>正式包不会因为安装了 npm package 自动入网。</small>
        </div>
        <div class="app-network-facts">
          <span><strong>${escapeHtml(draft.appId || 'app-id')}</strong><small>appId requested by SDK</small></span>
          <span><strong>${escapeHtml(productNetworkIdForDraft(draft))}</strong><small>ProductNetwork binding</small></span>
        </div>
      </article>
    </div>
  `;
}

function renderAppDnsRouteSection(draft) {
  const enabled = draft.dnsRouteEnabled !== false;
  const host = draft.dnsHost || launcherAppDefaultDnsHost(draft.appId);
  const routeId = draft.dnsRouteId || launcherAppDnsRouteId(host);
  const existingRoute = launcherAppExistingDnsRoute(draft.appId, host);
  return `
    <div class="app-dns-plan ${enabled ? '' : 'is-disabled'}">
      <label class="app-check-row">
        <input data-app-field="dnsRouteEnabled" type="checkbox" ${enabled ? 'checked' : ''} />
        <span aria-hidden="true"></span>
        <strong>Create or update DNS Route</strong>
      </label>
      <div class="app-editor-grid">
        <label class="app-form-field">
          <span>Domain</span>
          <input data-app-field="dnsHost" value="${escapeHtml(host)}" placeholder="${escapeHtml(launcherAppDefaultDnsHost(draft.appId))}" autocomplete="off" ${enabled ? '' : 'disabled'} />
        </label>
        <label class="app-form-field">
          <span>Upstream URL</span>
          <input data-app-field="dnsTargetUrl" value="${escapeHtml(draft.dnsTargetUrl || launcherAppDefaultUpstreamUrl(draft.onboardingTemplate))}" placeholder="http://127.0.0.1:8080" autocomplete="off" ${enabled ? '' : 'disabled'} />
        </label>
      </div>
      <div class="app-network-facts">
        <span><strong>${escapeHtml(routeId)}</strong><small>${existingRoute ? 'existing route will be updated' : 'route id'}</small></span>
        <span><strong>${escapeHtml(draft.dnsTarget || MX_INTERNAL_DNS_IP)}</strong><small>CoreDNS A record target</small></span>
        <span><strong>${escapeHtml(draft.dnsRouteTlsMode || 'internal')}</strong><small>gateway TLS mode</small></span>
        <span><strong>${draft.dnsRouteAuthRequired === false ? 'public' : 'auth required'}</strong><small>gateway auth</small></span>
      </div>
    </div>
  `;
}

function productNetworkIdForDraft(draft) {
  return cleanLauncherProductId(draft.appId) || 'created-on-save';
}

function renderAppRuntimeDefaults(draft) {
  const mode = draft.launcherMode === 'standalone' ? 'standalone' : 'embed';
  const updatePolicy = launcherAppEffectiveUpdatePolicy(draft);
  const channels = uniqueStringList(draft.channels).length ? uniqueStringList(draft.channels) : ['shadow', 'beta', 'stable'];
  const channelId = mode === 'standalone'
    ? productNetworkIdForDraft(draft)
    : normalizeStandaloneProductId(draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID);
  return `
    <div class="app-runtime-defaults">
      <span><strong>${escapeHtml(channels.join(' / '))}</strong><small>release lanes</small></span>
      <span><strong>${escapeHtml(updatePolicy)}</strong><small>update policy</small></span>
      <span><strong>${escapeHtml(channelId)}</strong><small>${mode === 'standalone' ? 'self channel' : 'selected channel'}</small></span>
      <span><strong>domestic-main</strong><small>default relay site</small></span>
    </div>
  `;
}

function renderAppCategoryOptions(selectedCategory) {
  const selected = String(selectedCategory || 'custom').trim() || 'custom';
  const categories = ['vpn', 'platform', 'network', 'custom'];
  if (!categories.includes(selected)) categories.push(selected);
  return categories.map((category) => (
    `<option value="${escapeHtml(category)}" ${category === selected ? 'selected' : ''}>${escapeHtml(category)}</option>`
  )).join('');
}

function renderAppModeChoice(value, selected, title, detail) {
  const active = value === selected;
  return `
    <label class="app-mode-choice ${active ? 'is-selected' : ''}">
      <input data-app-field="launcherMode" type="radio" name="launcherMode" value="${escapeHtml(value)}" ${active ? 'checked' : ''} />
      <span aria-hidden="true"></span>
      <strong>${escapeHtml(title)}</strong>
      <small>${escapeHtml(detail)}</small>
    </label>
  `;
}

function renderAppStandaloneNetworkSection(draft, conflict) {
  const appId = cleanLauncherProductId(draft.appId);
  const secondOctet = normalizeProductSecondOctet(draft.productSecondOctet, nextAvailableProductSecondOctet(appId || null, 'standalone'));
  const suggestedOctet = nextAvailableProductSecondOctet(appId || null, 'standalone');
  const ranges = relayProductNetworkShape(secondOctet);
  const serviceVip = serviceVipForProductSecondOctet(secondOctet, appId);
  const controlDefaults = standaloneControlDefaults(appId, serviceVip);
  const knownUsage = knownProductNetworkSecondOctets(appId || null)
    .slice(0, 5)
    .map((item) => `10.${item.secondOctet}.* ${launcherProductDisplayName(item.product.productId, item.product)}`)
    .join(' / ');
  return `
    <div class="app-network-panel ${conflict ? 'has-error' : ''}">
      <label class="app-form-field">
        <span>Standalone IP segment</span>
        <div class="app-network-octet">
          <b>10.</b>
          <input data-app-field="productSecondOctet" inputmode="numeric" min="1" max="254" type="number" value="${escapeHtml(secondOctet)}" />
          <b>.0.0/16</b>
        </div>
      </label>
      <div class="app-network-suggestion">
        <span>
          <strong>10.${escapeHtml(suggestedOctet)}.0.0/16</strong>
          <small>registry suggested next segment</small>
        </span>
        <button class="secondary-button" type="button" data-app-use-suggested-octet="${escapeHtml(suggestedOctet)}" ${suggestedOctet === secondOctet ? 'disabled' : ''}>Use suggested</button>
      </div>
      <p>${conflict ? `10.${escapeHtml(secondOctet)}.* is already used by ${escapeHtml(conflict.displayName || conflict.productId)}.` : 'Only standalone launcher mode owns an IP segment. Embed apps inherit their selected channel.'}</p>
      ${knownUsage ? `<p class="app-network-known">Known segments: ${escapeHtml(knownUsage)}</p>` : ''}
      <div class="app-network-facts">
        <span><strong>${escapeHtml(ranges.userLeaseStart)} - ${escapeHtml(ranges.userLeaseEnd)}</strong><small>password employees</small></span>
        <span><strong>${escapeHtml(ranges.feishuLeaseStart)} - ${escapeHtml(ranges.feishuLeaseEnd)}</strong><small>Feishu employees</small></span>
        <span><strong>${escapeHtml(ranges.anonymousLeaseStart)} - ${escapeHtml(ranges.anonymousLeaseEnd)}</strong><small>anonymous users</small></span>
        <span><strong>${escapeHtml(serviceVip)}</strong><small>service VIP</small></span>
        <span><strong>${escapeHtml(controlDefaults.internalControlIp)}</strong><small>control / DNS / proxy</small></span>
      </div>
    </div>
  `;
}

function renderAppEmbedNetworkSection(draft) {
  const channelId = normalizeStandaloneProductId(draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID);
  const channel = launcherProductNetwork(channelId);
  return `
    <div class="app-network-panel">
      <label class="app-form-field">
        <span>Standalone Channel</span>
        <select data-app-field="standaloneChannelProductId">
          ${renderRelayProductOptions(channelId)}
        </select>
      </label>
      <p>Embed mode is lightweight: no extra local tunnel owner, no separate WG service, and no editable product IP segment.</p>
      <div class="app-network-facts">
        <span><strong>${escapeHtml(launcherProductDisplayName(channelId, channel))}</strong><small>channel owner</small></span>
        <span><strong>${escapeHtml(channel.serviceVip || '10.88.100.1')}</strong><small>channel service VIP</small></span>
        <span><strong>${escapeHtml(channel.internalControlIp || channel.serviceVip || '10.88.100.1')}</strong><small>control / DNS / proxy</small></span>
        <span><strong>${escapeHtml(channel.userLeaseStart || '10.89.0.1')} - ${escapeHtml(channel.userLeaseEnd || '10.89.49.254')}</strong><small>password employees</small></span>
        <span><strong>${escapeHtml(channel.feishuLeaseStart || '10.89.50.1')} - ${escapeHtml(channel.feishuLeaseEnd || '10.89.99.254')}</strong><small>Feishu employees</small></span>
        <span><strong>${escapeHtml(channel.anonymousLeaseStart || '10.89.100.1')} - ${escapeHtml(channel.anonymousLeaseEnd || '10.89.254.254')}</strong><small>anonymous users</small></span>
      </div>
    </div>
  `;
}

function appEditorDraftFromForm(root) {
  const current = appCatalogEditorDraft() || {};
  const editing = state.appCatalogEditor?.mode === 'edit';
  const appId = editing
    ? cleanLauncherProductId(current.appId)
    : cleanLauncherProductId(appEditorValue(root, 'appId') || appEditorValue(root, 'displayName'));
  const launcherMode = appEditorValue(root, 'launcherMode') === 'standalone' ? 'standalone' : 'embed';
  const fallbackSecondOctet = current.productSecondOctet || nextAvailableProductSecondOctet(appId || null, launcherMode);
  const previousDefaultDnsHost = launcherAppDefaultDnsHost(current.appId);
  const rawDnsHost = appEditorValue(root, 'dnsHost') || current.dnsHost || launcherAppDefaultDnsHost(appId);
  const dnsHost = (!current.dnsHost || rawDnsHost === previousDefaultDnsHost)
    ? launcherAppDefaultDnsHost(appId)
    : rawDnsHost;
  const baseDraft = {
    ...current,
    appId,
    displayName: appEditorValue(root, 'displayName') || current.displayName || '',
    packageName: appEditorValue(root, 'packageName') || current.packageName || '',
    category: appEditorValue(root, 'category') || current.category || 'custom',
    version: appEditorValue(root, 'version') || current.version || '0.1.0',
    description: appEditorValue(root, 'description') || current.description || '',
    onboardingTemplate: appEditorValue(root, 'onboardingTemplate') || current.onboardingTemplate || 'standalone-service',
    launcherMode,
    standaloneChannelProductId: launcherMode === 'standalone'
      ? appId || current.appId || MX_H2I_PRODUCT_ID
      : normalizeStandaloneProductId(appEditorValue(root, 'standaloneChannelProductId') || current.standaloneChannelProductId || MX_H2I_PRODUCT_ID),
    productSecondOctet: normalizeProductSecondOctet(appEditorValue(root, 'productSecondOctet') || fallbackSecondOctet, fallbackSecondOctet),
    enabled: appEditorValue(root, 'enabled') !== false,
    channels: uniqueStringList(current.channels).length ? uniqueStringList(current.channels) : ['shadow', 'beta', 'stable'],
    accessDefaultDecision: appEditorValue(root, 'accessDefaultDecision') || current.accessDefaultDecision || 'private',
    accessAllowAdmin: appEditorValue(root, 'accessAllowAdmin') !== false,
    accessRequirePermissionGrant: appEditorValue(root, 'accessRequirePermissionGrant') === true,
    accessAllowRoles: appEditorValue(root, 'accessAllowRoles') || current.accessAllowRoles || '',
    accessAllowUserIds: appEditorValue(root, 'accessAllowUserIds') || current.accessAllowUserIds || '',
    accessAllowOrgIds: appEditorValue(root, 'accessAllowOrgIds') || current.accessAllowOrgIds || '',
    accessAllowRegisteredByAppIds: appEditorValue(root, 'accessAllowRegisteredByAppIds') || current.accessAllowRegisteredByAppIds || '',
    accessAllowHomeAppIds: appEditorValue(root, 'accessAllowHomeAppIds') || current.accessAllowHomeAppIds || '',
    dnsRouteEnabled: appEditorValue(root, 'dnsRouteEnabled') !== false,
    dnsHost,
    dnsRouteId: launcherAppDnsRouteId(dnsHost),
    dnsTarget: current.dnsTarget || MX_INTERNAL_DNS_IP,
    dnsTargetUrl: appEditorValue(root, 'dnsTargetUrl') || current.dnsTargetUrl || launcherAppDefaultUpstreamUrl(current.onboardingTemplate),
    dnsRouteTlsMode: current.dnsRouteTlsMode || 'internal',
    dnsRouteAuthRequired: current.dnsRouteAuthRequired !== false
  };
  if (!baseDraft.description) baseDraft.description = launcherAppDefaultDescription(baseDraft);
  return {
    ...baseDraft,
    requiredCapabilities: launcherAppEffectiveCapabilities(baseDraft),
    permissions: launcherAppEffectivePermissions(baseDraft),
    updatePolicy: launcherAppEffectiveUpdatePolicy(baseDraft)
  };
}

function bindAppEditorDrawerControls() {
  if (!appEditorDrawer || appEditorDrawer.hidden) return;
  const form = appEditorDrawer.querySelector('[data-app-editor]');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void saveAppCenterAppFromEditor(form);
  });
  for (const close of appEditorDrawer.querySelectorAll('[data-app-editor-close], [data-app-editor-cancel]')) {
    close.addEventListener('click', () => closeAppCatalogEditor());
  }
  for (const suggested of appEditorDrawer.querySelectorAll('[data-app-use-suggested-octet]')) {
    suggested.addEventListener('click', () => {
      const input = form.querySelector('[data-app-field="productSecondOctet"]');
      if (input) input.value = suggested.dataset.appUseSuggestedOctet || input.value;
      state.appCatalogEditor.draft = appEditorDraftFromForm(form);
      state.appCatalogFeedback = null;
      renderAppEditorDrawer();
    });
  }
  for (const control of appEditorDrawer.querySelectorAll('[data-app-field="launcherMode"], [data-app-field="standaloneChannelProductId"], [data-app-field="productSecondOctet"], [data-app-field="category"], [data-app-field="dnsRouteEnabled"], [data-app-field="onboardingTemplate"], [data-app-field="appId"], [data-app-field="displayName"], [data-app-field="dnsHost"], [data-app-field="dnsTargetUrl"], [data-app-field="accessDefaultDecision"], [data-app-field="accessAllowAdmin"], [data-app-field="accessRequirePermissionGrant"]')) {
    control.addEventListener('change', () => {
      const nextDraft = appEditorDraftFromForm(form);
      state.appCatalogEditor.draft = control.dataset.appField === 'onboardingTemplate'
        ? applyLauncherAppTemplateToDraft(nextDraft, control.value, { forceIdentity: state.appCatalogEditor?.mode !== 'edit', refreshDns: true })
        : nextDraft;
      state.appCatalogFeedback = null;
      renderAppEditorDrawer();
      if (control.dataset.appField === 'onboardingTemplate') {
        void hydrateAppCatalogEditorDefaultsFromServer({ forceIdentity: state.appCatalogEditor?.mode !== 'edit' });
      }
    });
  }
  for (const control of appEditorDrawer.querySelectorAll('[data-app-field]')) {
    control.addEventListener('input', () => {
      if (state.appCatalogEditor?.mode !== 'edit' && control.dataset.appField === 'displayName') {
        const appIdInput = form.querySelector('[data-app-field="appId"]');
        if (appIdInput && !String(appIdInput.value || '').trim()) {
          const generatedAppId = cleanLauncherProductId(control.value);
          if (generatedAppId) appIdInput.value = generatedAppId;
        }
      }
      state.appCatalogEditor.draft = appEditorDraftFromForm(form);
      state.appCatalogFeedback = null;
      if (control.dataset.appField === 'productSecondOctet') {
        renderAppEditorDrawer();
      }
    });
  }
}

function bindAppCatalogControls() {
  if (!appProductsPanel) return;
  bindAppCenterRegistryRefreshControls(appProductsPanel);
  const search = appProductsPanel.querySelector('[data-app-filter="search"]');
  if (search) {
    search.addEventListener('input', () => {
      state.appCatalogFilter = search.value;
      renderAppCatalogPanel();
    });
  }
  const mode = appProductsPanel.querySelector('[data-app-filter="mode"]');
  if (mode) {
    mode.addEventListener('change', () => {
      state.appCatalogModeFilter = mode.value || 'all';
      renderAppCatalogPanel();
    });
  }
  const create = appProductsPanel.querySelector('[data-app-new]');
  if (create) {
    create.addEventListener('click', () => {
      openAppCatalogEditor('create');
    });
  }
  for (const row of appProductsPanel.querySelectorAll('[data-app-select]')) {
    row.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      selectAppNode(row.dataset.appSelect);
    });
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectAppNode(row.dataset.appSelect);
    });
  }
  for (const button of appProductsPanel.querySelectorAll('[data-app-edit]')) {
    button.addEventListener('click', () => {
      openAppCatalogEditor('edit', button.dataset.appEdit);
    });
  }
  for (const button of appProductsPanel.querySelectorAll('[data-app-delete]')) {
    button.addEventListener('click', () => void deleteAppCenterAppFromCatalog(button.dataset.appDelete));
  }
}

function selectAppNode(appId) {
  const normalized = normalizeLauncherProductId(appId);
  state.activeAppNode = normalized;
  state.mxH2iSurface = 'product';
  state.appCatalogFeedback = null;
  closeMxH2iLeaseDrawer({ restoreFocus: false });
  renderAppCenterShell();
  if (normalized === MX_INSIGHT_HUB_APP_ID) void loadInsightHubOverview();
}

async function loadInsightHubOverview() {
  if (state.insightHubOverviewBusy) return;
  state.insightHubOverviewBusy = true;
  state.insightHubOverviewError = null;
  renderSelectedAppDetail();
  try {
    const payload = await fetchJson('/internal/v1/insight-hub/overview');
    state.insightHubOverview = payload.insightHub || null;
  } catch (error) {
    state.insightHubOverview = null;
    state.insightHubOverviewError = error.message;
  } finally {
    state.insightHubOverviewBusy = false;
    if (state.activeAppNode === MX_INSIGHT_HUB_APP_ID) renderSelectedAppDetail();
  }
}

function insightHubMetric(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '-';
}

function renderInsightHubOverviewCard(app) {
  if (app?.appId !== MX_INSIGHT_HUB_APP_ID) return '';
  const overview = state.insightHubOverview;
  const metrics = overview?.metrics || {};
  const status = state.insightHubOverviewBusy ? 'checking' : overview?.status || 'offline';
  const error = state.insightHubOverviewError || (!state.insightHubOverviewBusy ? overview?.message : '');
  return `
    <section class="app-workbench-panel insight-hub-overview" data-status="${escapeHtml(status)}" aria-label="MX Insight Hub health summary">
      <div class="insight-hub-overview-head">
        <div class="app-workbench-panel-head">
          <span>BI</span>
          <div>
            <strong>Data API Control Plane</strong>
            <small>Server-side health proxy; the Hub admin token never reaches this desktop.</small>
          </div>
        </div>
        <div class="action-row">
          <span class="insight-hub-status">${escapeHtml(status)}</span>
          <button class="secondary-button" type="button" data-insight-hub-refresh ${state.insightHubOverviewBusy ? 'disabled' : ''}>
            ${state.insightHubOverviewBusy ? 'Checking…' : 'Refresh'}
          </button>
        </div>
      </div>
      <div class="insight-hub-metrics">
        <span><strong>${escapeHtml(insightHubMetric(metrics.tenants))}</strong><small>tenants</small></span>
        <span><strong>${escapeHtml(insightHubMetric(metrics.consumers))}</strong><small>consumers</small></span>
        <span><strong>${escapeHtml(insightHubMetric(metrics.activeApiKeys))}</strong><small>active API keys</small></span>
        <span><strong>${escapeHtml(insightHubMetric(metrics.requests))}</strong><small>requests</small></span>
        <span><strong>${escapeHtml(insightHubMetric(metrics.units))}</strong><small>usage units</small></span>
        <span><strong>${escapeHtml(insightHubMetric(metrics.averageUpstreamLatencyMs))}</strong><small>upstream latency ms</small></span>
      </div>
      ${error ? `<p class="profile-feedback" data-kind="${overview?.status === 'online' ? 'success' : 'error'}">${escapeHtml(error)}</p>` : ''}
    </section>
  `;
}

function safeHttpEntrypoint(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function openHttpEntrypoint(value) {
  const url = safeHttpEntrypoint(value);
  if (!url) return false;
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (opened) opened.opener = null;
  return true;
}

function appEditorValue(root, field) {
  const elements = Array.from(root.querySelectorAll(`[data-app-field="${field}"]`));
  const element = elements.find((item) => item.type === 'radio' ? item.checked : true);
  if (!element) return null;
  if (element.type === 'checkbox') return element.checked;
  if (element.type === 'radio') return element.checked ? element.value : null;
  return blankToNull(element.value);
}

function launcherAppDnsRoutePayload(draft, appId) {
  const host = String(draft.dnsHost || launcherAppDefaultDnsHost(appId)).trim().toLowerCase();
  const routeId = draft.dnsRouteId || launcherAppDnsRouteId(host);
  return {
    routeId,
    host,
    dnsTarget: launcherAppEffectiveDnsTarget(draft, appId),
    targetUrl: blankToNull(draft.dnsTargetUrl) || launcherAppDefaultUpstreamUrl(draft.onboardingTemplate),
    enabled: true,
    tlsMode: draft.dnsRouteTlsMode || 'internal',
    authRequired: draft.dnsRouteAuthRequired !== false,
    requestedBy: 'desktop-admin'
  };
}

async function syncLauncherAppDnsRoute(draft, appId) {
  if (draft.dnsRouteEnabled === false) return null;
  const body = launcherAppDnsRoutePayload(draft, appId);
  const payload = await fetchJson(`/internal/v1/dns/reverse-proxy/routes/${encodeURIComponent(body.routeId)}`, {
    method: 'POST',
    body
  });
  await refreshDnsRoutesFromAdmin();
  return payload.route || body;
}

async function saveAppCenterAppFromEditor(root) {
  const draft = appEditorDraftFromForm(root);
  const appId = cleanLauncherProductId(draft.appId);
  if (!appId) {
    state.appCatalogFeedback = { kind: 'error', message: 'App ID is required.' };
    if (state.appCatalogEditor) state.appCatalogEditor.draft = draft;
    renderAppEditorDrawer();
    return;
  }
  const launcherMode = draft.launcherMode === 'standalone' ? 'standalone' : 'embed';
  const secondOctet = normalizeProductSecondOctet(draft.productSecondOctet, nextAvailableProductSecondOctet(appId, launcherMode));
  const conflict = launcherMode === 'standalone' ? productNetworkSecondOctetConflict(secondOctet, appId) : null;
  if (conflict) {
    state.appCatalogFeedback = {
      kind: 'error',
      message: `10.${secondOctet}.* is already used by ${conflict.displayName || conflict.productId}.`
    };
    if (state.appCatalogEditor) state.appCatalogEditor.draft = { ...draft, productSecondOctet: secondOctet };
    renderAppEditorDrawer();
    return;
  }
  const body = {
    appId,
    displayName: draft.displayName || appId,
    packageName: draft.packageName || '',
    category: draft.category || 'custom',
    version: draft.version || '0.1.0',
    description: draft.description || launcherAppDefaultDescription({ ...draft, appId, launcherMode }),
    launcherMode,
    standaloneChannelProductId: launcherMode === 'standalone'
      ? appId
      : normalizeStandaloneProductId(draft.standaloneChannelProductId || MX_H2I_PRODUCT_ID),
    productNetworkId: appId,
    channels: uniqueStringList(draft.channels).length ? uniqueStringList(draft.channels) : ['shadow', 'beta', 'stable'],
    permissions: launcherAppEffectivePermissions({ ...draft, appId, launcherMode }),
    requiredCapabilities: launcherAppEffectiveCapabilities({ ...draft, appId, launcherMode }),
    accessPolicy: {
      defaultDecision: ['public', 'authenticated', 'private'].includes(draft.accessDefaultDecision) ? draft.accessDefaultDecision : 'private',
      allowAdmin: draft.accessAllowAdmin !== false,
      allowRoles: stringListFromText(draft.accessAllowRoles),
      allowUserIds: stringListFromText(draft.accessAllowUserIds),
      allowOrgIds: stringListFromText(draft.accessAllowOrgIds),
      allowRegisteredByAppIds: stringListFromText(draft.accessAllowRegisteredByAppIds),
      allowHomeAppIds: stringListFromText(draft.accessAllowHomeAppIds),
      requirePermissionGrant: draft.accessRequirePermissionGrant === true
    },
    updatePolicy: launcherAppEffectiveUpdatePolicy({ ...draft, appId, launcherMode }),
    enabled: draft.enabled !== false,
    requestedBy: 'desktop-admin'
  };
  state.appCatalogBusy = true;
  state.appCatalogFeedback = null;
  if (state.appCatalogEditor) state.appCatalogEditor.draft = { ...draft, appId, productSecondOctet: secondOctet };
  renderAppEditorDrawer();
  try {
    let savedDnsRoute = null;
    if (launcherMode === 'standalone') {
      const ranges = relayProductNetworkShape(secondOctet);
      const materializedVip = serviceVipForProductSecondOctet(secondOctet, appId);
      const controlDefaults = standaloneControlDefaults(appId, materializedVip);
      const networkPayload = {
        productId: appId,
        displayName: body.displayName,
        mode: 'standalone',
        standaloneChannelProductId: appId,
        productIndex: productIndexForSecondOctet(secondOctet, appId),
        serviceVip: materializedVip,
        ...controlDefaults,
        ...ranges,
        defaultDomesticSiteId: selectedDomesticSiteId() || 'domestic-main',
        updatePolicy: launcherProductEffectiveUpdatePolicy({ ...draft, appId, launcherMode }),
        enabled: body.enabled,
        requestedBy: 'desktop-admin',
        requestId: `desktop-app-network-${Date.now()}`
      };
      const networkResponse = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(appId)}`, {
        method: 'POST',
        body: networkPayload
      });
      if (networkResponse.product) upsertLocalLauncherProduct(networkResponse.product);
    }
    const payload = await fetchJson(`/internal/v1/app-center/apps/${encodeURIComponent(appId)}`, {
      method: 'POST',
      body
    });
    const issuedCredential = payload.publisher?.credential;
    if (issuedCredential?.clientId && issuedCredential?.clientSecret) {
      window.prompt(
        'Release Publisher credential（仅显示一次，请立即保存到 CI/Vault）',
        `MX_RELEASE_CLIENT_ID=${issuedCredential.clientId}\nMX_RELEASE_CLIENT_SECRET=${issuedCredential.clientSecret}`
      );
    }
    savedDnsRoute = await syncLauncherAppDnsRoute({ ...draft, appId, launcherMode }, appId);
    const app = payload.app || body;
    state.appCenterApps = [
      app,
      ...orderedAppCenterApps().filter((item) => item.appId !== app.appId)
    ];
    state.activeAppNode = app.appId;
    state.appCatalogEditor = null;
    state.appCatalogFeedback = {
      kind: 'success',
      message: savedDnsRoute
        ? `${app.displayName || app.appId} saved with DNS route ${savedDnsRoute.host}.`
        : `${app.displayName || app.appId} saved.`
    };
    await refreshAppCenterNetwork();
  } catch (error) {
    state.appCatalogFeedback = { kind: 'error', message: error.message };
  } finally {
    state.appCatalogBusy = false;
    renderAppCenterShell();
  }
}

async function deleteAppCenterAppFromCatalog(appId) {
  const app = appCenterAppById(appId);
  if (!app || app.builtin || app.systemOwned) return;
  state.appCatalogBusy = true;
  state.appCatalogFeedback = null;
  renderAppCatalogPanel();
  try {
    await fetchJson(`/internal/v1/app-center/apps/${encodeURIComponent(app.appId)}`, { method: 'DELETE' });
    state.appCenterApps = orderedAppCenterApps().filter((item) => item.appId !== app.appId);
    if (state.activeAppNode === app.appId) state.activeAppNode = MX_H2I_PRODUCT_ID;
    state.appCatalogFeedback = { kind: 'success', message: `${app.displayName || app.appId} deleted.` };
  } catch (error) {
    state.appCatalogFeedback = { kind: 'error', message: error.message };
  } finally {
    state.appCatalogBusy = false;
    renderAppCenterShell();
  }
}

function renderLauncherFoundationCard() {
  const mxH2i = launcherProductNetwork(MX_H2I_PRODUCT_ID);
  const embedApps = orderedAppCenterApps().filter((app) => launcherModeForApp(app) === 'embed');
  const runtimeLeases = launcherLeasesForProduct(MX_H2I_PRODUCT_ID).filter((lease) => launcherLeaseIsRuntimeClient(lease));
  const networkProductCount = asArray(state.launcherProducts)
    .filter((product) => product?.productId !== LAUNCHER_FOUNDATION_PRODUCT_ID)
    .length;
  const productCount = Math.max(networkProductCount, orderedAppCenterApps().length, 3);
  const error = state.appCenterAppsError || state.launcherProductsError || state.launcherLeasesError || '';
  return `
    <section class="setup-guide-card launcher-foundation-card">
      <div>
        <span class="site-kind">Launcher Foundation</span>
        <strong>Launcher is the shared base; apps choose standalone or embed mode</strong>
        <p>MX-H2I is the default VPN app and owns the standalone channel. AppCenter, H2O, and custom embed apps reuse that channel without installing another TUN/WG/DNS owner.</p>
      </div>
      <div class="launcher-foundation-facts">
        <span><strong>standalone</strong><small>${escapeHtml(launcherProductDisplayName(MX_H2I_PRODUCT_ID, mxH2i))} / employee ${escapeHtml(formatLeaseRange(mxH2i.userLeaseStart, mxH2i.userLeaseEnd))} / Feishu ${escapeHtml(formatLeaseRange(mxH2i.feishuLeaseStart, mxH2i.feishuLeaseEnd))}</small></span>
        <span><strong>embed</strong><small>${escapeHtml(embedApps.map((app) => app.displayName || app.appId).join(' / ') || 'custom apps')} via MX-H2I</small></span>
        <span><strong>${escapeHtml(String(runtimeLeases.length))}</strong><small>runtime client leases</small></span>
        <span><strong>${escapeHtml(String(productCount))}</strong><small>registered products</small></span>
      </div>
      ${error ? `<p class="profile-feedback" data-kind="error">${escapeHtml(error)}</p>` : ''}
    </section>
  `;
}

function renderLauncherFoundationOverview() {
  if (!launcherFoundationOverview) return;
  launcherFoundationOverview.innerHTML = renderLauncherFoundationCard();
}

function renderAppCenterProductNetwork() {
  renderSelectedAppDetail();
}

function launcherLeaseRuntimeMetadataLabel(lease) {
  const value = (field) => String(lease?.[field] ?? '').trim() || '-';
  return [
    `user ${value('userId')}`,
    `install ${value('installId')}`,
    `device ${value('deviceId')}`,
    `model ${value('deviceModel')}`,
    `platform ${value('platform')}`,
    `os ${value('osVersion')}`,
    `app ${value('appVersion')}`,
    `lease ${value('leaseId')}`
  ].join(' / ');
}

function anonymousEnrollmentPolicyForProduct(product) {
  const value = String(product?.anonymousEnrollmentPolicy || '').trim();
  return ['enabled', 'drain', 'disabled'].includes(value) ? value : 'enabled';
}

function anonymousUiVisibilityForProduct(product) {
  const value = String(product?.anonymousUiVisibility || '').trim();
  if (['primary', 'advanced', 'hidden'].includes(value)) return value;
  return product?.productId === MX_H2I_PRODUCT_ID ? 'advanced' : 'primary';
}

function mxH2iLeaseIdentityGroup(lease) {
  if (lease?.identityKind === 'user') return 'employee';
  if (lease?.identityKind === 'anonymous') return 'anonymous';
  const thirdOctet = Number(String(lease?.leaseIp || '').split('.')[2]);
  return Number.isInteger(thirdOctet) && thirdOctet < 100 ? 'employee' : 'anonymous';
}

function mxH2iLeaseIdentityLabel(lease) {
  if (mxH2iLeaseIdentityGroup(lease) === 'anonymous') return 'Anonymous';
  return lease?.leaseProfile === 'feishu' ? 'Employee · Feishu' : 'Employee · Password';
}

function mxH2iLeaseSubject(lease) {
  if (mxH2iLeaseIdentityGroup(lease) === 'anonymous') return 'anonymous';
  if (lease?.leaseProfile === 'feishu') return String(lease?.userDisplayName || '姓名不可用');
  return String(lease?.userDisplayName || lease?.userAccount || lease?.userId || 'employee');
}

function mxH2iLeaseAccount(lease) {
  if (mxH2iLeaseIdentityGroup(lease) === 'anonymous') return '';
  return String(lease?.userAccount || lease?.userId || '').trim();
}

function mxH2iLeaseAuditIdentity(lease) {
  if (mxH2iLeaseIdentityGroup(lease) === 'anonymous') return '';
  return [...new Set([
    String(lease?.userAccount || '').trim(),
    String(lease?.userId || '').trim()
  ].filter(Boolean))].join(' · ');
}

function mxH2iLeaseSourceIp(lease) {
  return String(lease?.sourceIp || '').trim() || 'not recorded';
}

function mxH2iLeaseDevice(lease) {
  return String(lease?.deviceLabel || lease?.deviceModel || lease?.deviceId || lease?.installId || '-');
}

function mxH2iLeasePlatform(lease) {
  return [lease?.platform, lease?.osVersion, lease?.appVersion ? `app ${lease.appVersion}` : '']
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .join(' / ') || '-';
}

function mxH2iLeaseObservedAt(lease) {
  return lease?.lastSeenAt || lease?.lastHandshakeAt || null;
}

function mxH2iLeaseRecordUpdatedAt(lease) {
  return lease?.updatedAt || lease?.createdAt || null;
}

function mxH2iLeaseExpiryAt(lease) {
  return lease?.expiresAt || null;
}

function mxH2iLeaseSearchText(lease) {
  return [
    mxH2iLeaseIdentityLabel(lease),
    mxH2iLeaseSubject(lease),
    mxH2iLeaseAccount(lease),
    lease?.userId,
    mxH2iLeaseSourceIp(lease),
    lease?.leaseIp,
    mxH2iLeaseDevice(lease),
    mxH2iLeasePlatform(lease),
    lease?.leaseId,
    lease?.appId,
    lease?.productId
  ].map((value) => String(value || '').toLowerCase()).join(' ');
}

function mxH2iLeasePage(leases, filter = {}) {
  const query = String(filter.query || '').trim().toLowerCase();
  const identity = ['employee', 'feishu', 'anonymous'].includes(filter.identity) ? filter.identity : 'all';
  const app = String(filter.app || 'all').trim().toLowerCase() || 'all';
  const filtered = asArray(leases).filter((lease) => (
    (identity === 'all' || mxH2iTopologyLeaseGroup(lease) === identity)
    && (app === 'all' || String(lease?.appId || '').trim().toLowerCase() === app)
    && (!query || mxH2iLeaseSearchText(lease).includes(query))
  ));
  const totalPages = Math.max(1, Math.ceil(filtered.length / MX_H2I_LEASE_PAGE_SIZE));
  const requestedPage = Number.parseInt(filter.page, 10);
  const page = Math.min(Math.max(Number.isFinite(requestedPage) ? requestedPage : 1, 1), totalPages);
  const startIndex = (page - 1) * MX_H2I_LEASE_PAGE_SIZE;
  return {
    rows: filtered.slice(startIndex, startIndex + MX_H2I_LEASE_PAGE_SIZE),
    page,
    totalPages,
    filteredCount: filtered.length,
    totalCount: asArray(leases).length,
    rangeStart: filtered.length ? startIndex + 1 : 0,
    rangeEnd: Math.min(startIndex + MX_H2I_LEASE_PAGE_SIZE, filtered.length)
  };
}

function renderMxH2iLeaseTableRow(lease) {
  const identity = mxH2iLeaseIdentityGroup(lease);
  const observedAt = mxH2iLeaseObservedAt(lease);
  const recordUpdatedAt = mxH2iLeaseRecordUpdatedAt(lease);
  const sourceIp = mxH2iLeaseSourceIp(lease);
  const expiresAt = mxH2iLeaseExpiryAt(lease);
  const leaseKey = String(lease?.leaseId || lease?.leaseIp || lease?.installId || '').trim();
  return `
    <tr data-mx-h2i-lease-row data-mx-h2i-lease-open="${escapeHtml(leaseKey)}" data-product-id="${escapeHtml(lease.productId || '')}" data-identity="${escapeHtml(identity)}" data-search="${escapeHtml(mxH2iLeaseSearchText(lease))}" tabindex="0" aria-label="Open ${escapeHtml(mxH2iLeaseSubject(lease))} connection details">
      <td><strong>${escapeHtml(mxH2iLeaseSubject(lease))}</strong><small>${escapeHtml([mxH2iLeaseIdentityLabel(lease), mxH2iLeaseAuditIdentity(lease)].filter(Boolean).join(' · '))}</small></td>
      <td><strong>${escapeHtml(sourceIp)}</strong><small>${sourceIp === 'not recorded' ? 'legacy lease' : 'enrollment / renewal HTTP source'}</small></td>
      <td><strong>${escapeHtml(lease.leaseIp || '-')}</strong><small>${escapeHtml(lease.leaseId || '-')}</small></td>
      <td><strong>${escapeHtml(mxH2iLeaseDevice(lease))}</strong><small>${escapeHtml(lease.installId || lease.deviceId || '-')}</small></td>
      <td><strong>${escapeHtml(mxH2iLeasePlatform(lease))}</strong><small>${escapeHtml(`${lease.productId || '-'}${lease.appId ? ` · requester ${lease.appId}` : ''}`)}</small></td>
      <td><strong>${escapeHtml(observedAt ? formatTime(observedAt) : 'not observed')}</strong><small>${escapeHtml(recordUpdatedAt ? `record updated ${formatTime(recordUpdatedAt)}` : 'no runtime observation')}</small></td>
      <td><strong>${escapeHtml(expiresAt ? formatTime(expiresAt) : '-')}</strong><small>${escapeHtml(lease.status || 'active')}</small></td>
    </tr>
  `;
}

function mxH2iLeasePageSummary(page) {
  return `${page.rangeStart}-${page.rangeEnd} of ${page.filteredCount} matched · ${page.totalCount} total active · page ${page.page}/${page.totalPages}`;
}

function mxH2iTopologyLeaseGroup(lease) {
  if (mxH2iLeaseIdentityGroup(lease) === 'anonymous') return 'anonymous';
  return lease?.leaseProfile === 'feishu' ? 'feishu' : 'employee';
}

function mxH2iTopologyGroupLabel(group) {
  if (group === 'feishu') return 'Feishu employee';
  if (group === 'anonymous') return 'Anonymous';
  return 'Employee · Password';
}

function mxH2iTopologyProductId(lease) {
  return String(lease?.productId || '').trim().toLowerCase();
}

function mxH2iTopologyGroupNodeId(productId, group) {
  return `group:${productId}:${group}`;
}

function mxH2iTopologyClientNodeId(lease) {
  return `client:${mxH2iTopologyProductId(lease)}:${mxH2iLeaseDrawerKey(lease)}`;
}

function mxH2iTopologyGroupNode(leases, nodeId) {
  const match = String(nodeId || '').match(/^group:([^:]+):(employee|feishu|anonymous)$/);
  if (!match) return null;
  const [, productId, group] = match;
  if (!asArray(leases).some((lease) => mxH2iTopologyProductId(lease) === productId && mxH2iTopologyLeaseGroup(lease) === group)) return null;
  return { productId, group };
}

function mxH2iTopologyMachineKey(lease) {
  const machineId = String(
    lease?.deviceId
    || lease?.installId
    || lease?.publicKey
    || lease?.leaseId
    || lease?.leaseIp
    || ''
  ).trim();
  if (!machineId) return '';
  return `${mxH2iTopologyProductId(lease) || 'unknown-product'}:${machineId}`;
}

function mxH2iTopologyInventorySummary(leases) {
  const rows = asArray(leases);
  const groups = { employee: 0, feishu: 0, anonymous: 0 };
  const machines = new Set();
  const machinesByGroup = {
    employee: new Set(),
    feishu: new Set(),
    anonymous: new Set()
  };
  for (const lease of rows) {
    const group = mxH2iTopologyLeaseGroup(lease);
    groups[group] += 1;
    const machineKey = mxH2iTopologyMachineKey(lease);
    if (machineKey) {
      machines.add(machineKey);
      machinesByGroup[group].add(machineKey);
    }
  }
  return {
    leaseCount: rows.length,
    machineCount: machines.size,
    groups,
    groupMachines: {
      employee: machinesByGroup.employee.size,
      feishu: machinesByGroup.feishu.size,
      anonymous: machinesByGroup.anonymous.size
    }
  };
}

function mxH2iTopologyWindow(leases, view = state.mxH2iTopologyView) {
  const rows = asArray(leases);
  const query = String(view?.query || '').trim().toLowerCase();
  const identity = ['employee', 'feishu', 'anonymous'].includes(view?.identity) ? view.identity : 'all';
  const filtered = rows
    .filter((lease) => (
      (identity === 'all' || mxH2iTopologyLeaseGroup(lease) === identity)
      && (!query || `${mxH2iTopologyGroupLabel(mxH2iTopologyLeaseGroup(lease))} ${mxH2iLeaseSearchText(lease)}`.toLowerCase().includes(query))
    ))
    .slice()
    .sort((left, right) => (
      mxH2iTopologyLeaseGroup(left).localeCompare(mxH2iTopologyLeaseGroup(right))
      || String(left?.leaseIp || left?.leaseId || '').localeCompare(String(right?.leaseIp || right?.leaseId || ''))
    ));
  const totalPages = Math.max(1, Math.ceil(filtered.length / MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE));
  const requestedPage = Number.parseInt(view?.page, 10);
  const page = Math.min(Math.max(Number.isFinite(requestedPage) ? requestedPage : 1, 1), totalPages);
  const startIndex = (page - 1) * MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE;
  return {
    rows: filtered.slice(startIndex, startIndex + MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE),
    page,
    totalPages,
    filteredCount: filtered.length,
    totalCount: rows.length,
    rangeStart: filtered.length ? startIndex + 1 : 0,
    rangeEnd: Math.min(startIndex + MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE, filtered.length),
    all: mxH2iTopologyInventorySummary(rows),
    matched: mxH2iTopologyInventorySummary(filtered)
  };
}

function mxH2iRuntimeObservationFromPayload(payload, lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const productId = mxH2iTopologyProductId(lease);
  const observation = payload?.runtimeObservation;
  if (!observation || typeof observation !== 'object') {
    throw new Error('Runtime observation response was missing its evidence envelope.');
  }
  if (!leaseId || String(observation.leaseId || '').trim() !== leaseId) {
    throw new Error('Runtime observation response did not match the selected lease.');
  }
  if (String(observation.productId || '').trim().toLowerCase() !== productId) {
    throw new Error('Runtime observation response did not match the selected ProductNetwork.');
  }
  if (observation.source !== 'domestic-relay-manual' || observation.plane !== 'domestic') {
    throw new Error('Runtime observation response did not identify the Domestic manual source.');
  }
  const observedAt = String(observation.observedAt || '');
  const observedAtMs = Date.parse(observedAt);
  const status = String(observation.status || '');
  const peerConfigured = String(observation.peerConfigured || '');
  const latestHandshakeEpoch = observation.latestHandshakeEpoch;
  const rxBytes = observation.rxBytes;
  const txBytes = observation.txBytes;
  if (!Number.isFinite(observedAtMs)
    || !['observed', 'unavailable', 'failed'].includes(status)
    || typeof observation.stale !== 'boolean'
    || !['yes', 'no', 'unknown'].includes(peerConfigured)
    || (latestHandshakeEpoch !== null
      && (!Number.isSafeInteger(latestHandshakeEpoch)
        || latestHandshakeEpoch < 0
        || !Number.isFinite(new Date(latestHandshakeEpoch * 1000).getTime())
        || (latestHandshakeEpoch * 1000) > observedAtMs + (5 * 60 * 1000)))
    || (rxBytes !== null && (!Number.isSafeInteger(rxBytes) || rxBytes < 0))
    || (txBytes !== null && (!Number.isSafeInteger(txBytes) || txBytes < 0))) {
    throw new Error('Runtime observation response contained invalid sample counters or time.');
  }
  return {
    leaseId,
    productId,
    observedAt,
    observedAtMs,
    source: 'domestic-relay-manual',
    plane: 'domestic',
    status,
    stale: observation.stale,
    peerConfigured,
    latestHandshakeEpoch,
    rxBytes,
    txBytes
  };
}

function mxH2iRuntimeAverage(samples) {
  const [previous, current] = asArray(samples).slice(-2);
  if (!previous || !current) return null;
  if (previous.status !== 'observed' || current.status !== 'observed' || previous.stale || current.stale) return null;
  if (![previous.rxBytes, previous.txBytes, current.rxBytes, current.txBytes]
    .every((value) => Number.isSafeInteger(value) && value >= 0)) return null;
  const elapsedSeconds = (Number(current.observedAtMs) - Number(previous.observedAtMs)) / 1000;
  const rxDelta = Number(current.rxBytes) - Number(previous.rxBytes);
  const txDelta = Number(current.txBytes) - Number(previous.txBytes);
  if (!Number.isFinite(elapsedSeconds)
    || elapsedSeconds <= 0
    || !Number.isFinite(rxDelta)
    || rxDelta < 0
    || !Number.isFinite(txDelta)
    || txDelta < 0) return null;
  return {
    elapsedSeconds,
    rxBytesPerSecond: rxDelta / elapsedSeconds,
    txBytesPerSecond: txDelta / elapsedSeconds
  };
}

function mxH2iTrafficHistoryFromPayload(payload, lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const productId = mxH2iTopologyProductId(lease);
  const history = payload?.trafficHistory;
  if (!history || typeof history !== 'object') {
    throw new Error('Traffic history response was missing its evidence envelope.');
  }
  if (!leaseId || String(history.leaseId || '').trim() !== leaseId) {
    throw new Error('Traffic history response did not match the selected lease.');
  }
  if (String(history.productId || '').trim().toLowerCase() !== productId) {
    throw new Error('Traffic history response did not match the selected ProductNetwork.');
  }
  if (history.source !== 'domestic-relay-snapshot' || history.plane !== 'domestic') {
    throw new Error('Traffic history response did not identify the Domestic scheduled source.');
  }
  const siteId = String(history.siteId || '').trim();
  const intervalSeconds = history.intervalSeconds;
  const retentionSamples = history.retentionSamples;
  const rawSamples = history.samples;
  if (!siteId
    || siteId.length > 120
    || !Number.isSafeInteger(intervalSeconds)
    || intervalSeconds < 60
    || intervalSeconds > 86400
    || !Number.isSafeInteger(retentionSamples)
    || retentionSamples < 1
    || retentionSamples > 288
    || typeof history.stale !== 'boolean'
    || !Array.isArray(rawSamples)
    || rawSamples.length > 12) {
    throw new Error('Traffic history response contained invalid schedule metadata.');
  }
  let previousObservedAtMs = -1;
  const samples = rawSamples.map((sample) => {
    const snapshotId = String(sample?.snapshotId || '').trim();
    const observedAt = String(sample?.observedAt || '');
    const observedAtMs = Date.parse(observedAt);
    const status = String(sample?.status || '');
    const peerConfigured = String(sample?.peerConfigured || '');
    const attribution = String(sample?.attribution || '');
    const sharedLeaseCount = sample?.sharedLeaseCount;
    const latestHandshakeEpoch = sample?.latestHandshakeEpoch;
    const rxBytes = sample?.rxBytes;
    const txBytes = sample?.txBytes;
    const relayRxBytesPerSecond = sample?.relayRxBytesPerSecond;
    const relayTxBytesPerSecond = sample?.relayTxBytesPerSecond;
    const rateWindowSeconds = sample?.rateWindowSeconds;
    const counters = [rxBytes, txBytes];
    const rates = [relayRxBytesPerSecond, relayTxBytesPerSecond];
    if (!snapshotId
      || snapshotId.length > 160
      || !Number.isFinite(observedAtMs)
      || observedAtMs <= previousObservedAtMs
      || !['observed', 'unavailable', 'failed'].includes(status)
      || !['yes', 'no', 'unknown'].includes(peerConfigured)
      || !['exact', 'shared-peer'].includes(attribution)
      || !Number.isSafeInteger(sharedLeaseCount)
      || sharedLeaseCount < 1
      || (attribution === 'exact' && sharedLeaseCount !== 1)
      || (attribution === 'shared-peer' && sharedLeaseCount < 2)
      || (latestHandshakeEpoch !== null
        && (!Number.isSafeInteger(latestHandshakeEpoch)
          || latestHandshakeEpoch < 0
          || !Number.isFinite(new Date(latestHandshakeEpoch * 1000).getTime())
          || (latestHandshakeEpoch * 1000) > observedAtMs + (5 * 60 * 1000)))
      || counters.some((value) => value !== null && (!Number.isSafeInteger(value) || value < 0))
      || rates.some((value) => value !== null && (!Number.isFinite(value) || value < 0))
      || ((rxBytes === null) !== (txBytes === null))
      || ((relayRxBytesPerSecond === null) !== (relayTxBytesPerSecond === null))
      || ((relayRxBytesPerSecond === null) !== (rateWindowSeconds === null))
      || (rateWindowSeconds !== null && (!Number.isFinite(rateWindowSeconds) || rateWindowSeconds <= 0))
      || (relayRxBytesPerSecond !== null && (status !== 'observed' || peerConfigured !== 'yes' || rxBytes === null))) {
      throw new Error('Traffic history response contained an invalid or out-of-order sample.');
    }
    previousObservedAtMs = observedAtMs;
    return {
      snapshotId,
      observedAt,
      observedAtMs,
      status,
      peerConfigured,
      attribution,
      sharedLeaseCount,
      latestHandshakeEpoch,
      rxBytes,
      txBytes,
      relayRxBytesPerSecond,
      relayTxBytesPerSecond,
      rateWindowSeconds
    };
  });
  return {
    leaseId,
    productId,
    siteId,
    source: 'domestic-relay-snapshot',
    plane: 'domestic',
    intervalSeconds,
    retentionSamples,
    stale: history.stale,
    samples
  };
}

function mxH2iTrafficHistoryLatestSample(history) {
  return asArray(history?.samples).at(-1) || null;
}

function mxH2iTrafficHistoryForLease(lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const productId = mxH2iTopologyProductId(lease);
  const trafficState = state.mxH2iTopologyTrafficHistory;
  if (!leaseId
    || trafficState?.leaseId !== leaseId
    || trafficState?.productId !== productId) return null;
  return trafficState;
}

function mxH2iTrafficAttributionLabel(sample) {
  if (!sample) return 'attribution unavailable';
  return sample.attribution === 'shared-peer'
    ? `shared WG peer aggregate · ${sample.sharedLeaseCount} leases`
    : 'exact lease peer';
}

function mxH2iTrafficWindowLabel(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return 'window unavailable';
  if (seconds < 60) return `${seconds >= 10 ? seconds.toFixed(0) : seconds.toFixed(1)}s window`;
  if (seconds < 3600) {
    const minutes = seconds / 60;
    return `${minutes >= 10 ? minutes.toFixed(0) : minutes.toFixed(1)}m window`;
  }
  const hours = seconds / 3600;
  return `${hours >= 10 ? hours.toFixed(0) : hours.toFixed(1)}h window`;
}

function mxH2iByteCount(value) {
  if (value === null || value === undefined) return 'not observed';
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return 'not observed';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB'];
  let amount = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && amount >= 1024; index += 1) {
    amount /= 1024;
    unit = units[index];
  }
  return `${amount >= 10 ? amount.toFixed(1) : amount.toFixed(2)} ${unit}`;
}

function mxH2iByteRate(value) {
  const bytesPerSecond = Number(value);
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond < 0) return 'not calculated';
  if (bytesPerSecond < 1024) {
    return `${bytesPerSecond >= 10 ? bytesPerSecond.toFixed(1) : bytesPerSecond.toFixed(2)} B/s`;
  }
  const units = ['KiB/s', 'MiB/s', 'GiB/s', 'TiB/s'];
  let amount = bytesPerSecond / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && amount >= 1024; index += 1) {
    amount /= 1024;
    unit = units[index];
  }
  return `${amount >= 10 ? amount.toFixed(1) : amount.toFixed(2)} ${unit}`;
}

function mxH2iDomesticHandshake(value) {
  const epochSeconds = Number(value);
  if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) return 'not observed';
  const handshake = new Date(epochSeconds * 1000);
  if (!Number.isFinite(handshake.getTime())) return 'not observed';
  return formatTime(handshake.toISOString());
}

function renderMxH2iTopologyNodeActions(lease) {
  const productId = mxH2iTopologyProductId(lease);
  const productName = launcherProductDisplayName(productId, launcherProductById(productId));
  const employee = mxH2iLeaseIdentityGroup(lease) === 'employee' && Boolean(lease?.userId);
  const productSelected = launcherNetworkSelectedProductId() === productId;
  const nodeId = mxH2iTopologyClientNodeId(lease);
  return `
    <section class="mx-h2i-topology-node-actions" aria-label="Selected node actions">
      <article>
        <div><strong>${employee ? `${escapeHtml(productName)} user access` : 'Connection details'}</strong><span>${employee
          ? productSelected
            ? 'Product-scoped Ban / Unban is available in the confirmation drawer.'
            : `Select ${escapeHtml(productName)} in the drawer before changing product-scoped access.`
          : 'Anonymous leases do not have a user identity that can be individually banned.'}</span></div>
        <button class="primary-button" type="button" data-mx-h2i-topology-open-selected="${escapeHtml(nodeId)}">${employee ? 'Open Ban / Unban controls' : 'Open connection details'}</button>
      </article>
      <article data-available="false">
        <div><strong>Disconnect tunnel</strong><span>Unavailable until peer-safe WG removal and admission reconciliation are implemented.</span></div>
        <button class="secondary-button" type="button" disabled title="Requires peer-safe WG removal and admission reconciliation">Unavailable</button>
      </article>
      <article data-available="read-only">
        <div><strong>Scheduled traffic snapshots</strong><span>Stored Domestic counter intervals load once when this node is selected. They are historical averages, not live or end-to-end speed.</span></div>
        <span class="health-chip" data-health="ready">READ-ONLY</span>
      </article>
      <article data-available="false">
        <div><strong>Traffic limit</strong><span>Unavailable until a product- and peer-scoped enforcement backend exists.</span></div>
        <button class="secondary-button" type="button" disabled title="Traffic policy enforcement backend is not available">Needs backend</button>
      </article>
    </section>
  `;
}

function renderMxH2iTopologyTrafficHistory(lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const trafficState = mxH2iTrafficHistoryForLease(lease);
  const history = trafficState?.history || null;
  const samples = asArray(history?.samples);
  const latest = mxH2iTrafficHistoryLatestSample(history);
  const rateAvailable = history?.stale === false
    && latest?.status === 'observed'
    && latest?.peerConfigured === 'yes'
    && Number.isFinite(latest?.relayRxBytesPerSecond)
    && Number.isFinite(latest?.relayTxBytesPerSecond);
  const intervalLabel = history?.intervalSeconds
    ? `${Math.round(history.intervalSeconds / 60)} min schedule`
    : 'scheduled interval not loaded';
  let content = '<div class="empty-state">Select this node to load its stored Domestic traffic snapshots.</div>';
  if (!leaseId) {
    content = '<div class="empty-state">Traffic history is unavailable because the lease ID was not recorded.</div>';
  } else if (trafficState?.loading) {
    content = '<div class="empty-state">Loading stored Domestic traffic snapshots…</div>';
  } else if (trafficState?.error) {
    content = `<div class="feedback error">Traffic snapshot history unavailable: ${escapeHtml(trafficState.error)}</div>`;
  } else if (history && !samples.length) {
    content = '<div class="empty-state">No scheduled snapshot has been stored for this lease yet.</div>';
  } else if (history && latest) {
    const attribution = mxH2iTrafficAttributionLabel(latest);
    content = `
      <dl class="mx-h2i-topology-selection-grid">
        <div><dt>Client download</dt><dd>${escapeHtml(rateAvailable ? mxH2iByteRate(latest.relayTxBytesPerSecond) : 'not calculated')}</dd><small>Domestic relay TX · interval average</small></div>
        <div><dt>Client upload</dt><dd>${escapeHtml(rateAvailable ? mxH2iByteRate(latest.relayRxBytesPerSecond) : 'not calculated')}</dd><small>Domestic relay RX · interval average</small></div>
        <div><dt>Latest handshake</dt><dd>${escapeHtml(mxH2iDomesticHandshake(latest.latestHandshakeEpoch))}</dd><small>WG handshake timestamp, not an online claim</small></div>
        <div><dt>Sample freshness</dt><dd>${escapeHtml(history.stale ? 'stale' : 'current for schedule')}</dd><small>${escapeHtml(formatTime(latest.observedAt))} · ${escapeHtml(intervalLabel)}</small></div>
        <div><dt>Rate attribution</dt><dd>${escapeHtml(attribution)}</dd><small>${latest.attribution === 'shared-peer' ? 'peer aggregate; never counted as this node’s exclusive traffic' : 'mapped to this lease peer series'}</small></div>
        <div><dt>Stored history</dt><dd>${escapeHtml(String(samples.length))} samples</dd><small>${escapeHtml(history.siteId)} · maximum ${escapeHtml(String(history.retentionSamples))} retained</small></div>
      </dl>
      <div class="mx-h2i-traffic-history-list" aria-label="Recent scheduled traffic intervals">
        ${samples.slice(-6).reverse().map((sample) => {
          const hasRate = sample.status === 'observed'
            && sample.peerConfigured === 'yes'
            && Number.isFinite(sample.relayRxBytesPerSecond)
            && Number.isFinite(sample.relayTxBytesPerSecond);
          return `
            <article data-attribution="${escapeHtml(sample.attribution)}">
              <time>${escapeHtml(formatTime(sample.observedAt))}</time>
              <strong>${escapeHtml(hasRate ? `↓ ${mxH2iByteRate(sample.relayTxBytesPerSecond)} · ↑ ${mxH2iByteRate(sample.relayRxBytesPerSecond)}` : 'interval rate unavailable')}</strong>
              <small>${escapeHtml(`${mxH2iTrafficAttributionLabel(sample)} · ${mxH2iTrafficWindowLabel(sample.rateWindowSeconds)}`)}</small>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }
  return `
    <section class="mx-h2i-topology-traffic" data-mx-h2i-topology-traffic-history aria-live="polite">
      <div class="mx-h2i-topology-runtime-head">
        <div><strong>Historical traffic snapshots</strong><span>Low-frequency, stored Domestic WG evidence. ↓ uses relay TX (client download); ↑ uses relay RX (client upload). It does not prove online state or Internal/end-to-end throughput.</span></div>
        <button class="secondary-button" type="button" data-mx-h2i-topology-refresh-traffic="${escapeHtml(mxH2iTopologyClientNodeId(lease))}" ${!leaseId || trafficState?.loading ? 'disabled' : ''}>${trafficState?.loading ? 'Loading…' : 'Refresh history'}</button>
      </div>
      ${content}
    </section>
  `;
}

function renderMxH2iTrafficPolicyReservation(lease) {
  const scope = [mxH2iTopologyProductId(lease), lease?.leaseIp || 'lease IP unavailable'].filter(Boolean).join(' · ');
  return `
    <section class="mx-h2i-traffic-policy" aria-label="Reserved traffic enforcement controls">
      <div class="mx-h2i-topology-runtime-head">
        <div><strong>Traffic policy reservation</strong><span>Read-only contract placeholder. No tc, nftables, iptables, route, port, or WireGuard setting is changed here.</span></div>
        <span class="health-chip" data-health="unknown">NOT ENFORCED</span>
      </div>
      <dl class="mx-h2i-topology-selection-grid">
        <div><dt>Desired</dt><dd>unlimited</dd><small>no persisted per-lease policy yet</small></div>
        <div><dt>Effective</dt><dd>not observed</dd><small>requires enforcement read-back</small></div>
        <div><dt>Future scope key</dt><dd>${escapeHtml(scope)}</dd><small>ProductNetwork + lease /32 + generation</small></div>
        <div><dt>Planned adapters</dt><dd>tc · nftables / iptables</dd><small>bandwidth, route, port and ACL enforcement</small></div>
      </dl>
      <div class="action-row">
        <button class="secondary-button" type="button" disabled title="Requires desired/effective policy reconciliation and read-back">Set bandwidth</button>
        <button class="secondary-button" type="button" disabled title="Requires desired/effective policy reconciliation and read-back">Route / port policy</button>
      </div>
    </section>
  `;
}

function renderMxH2iTopologyRuntimeObservation(lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const productId = mxH2iTopologyProductId(lease);
  const current = leaseId
    && state.mxH2iTopologyRuntimeObservation.leaseId === leaseId
    && state.mxH2iTopologyRuntimeObservation.productId === productId;
  const observationState = current ? state.mxH2iTopologyRuntimeObservation : null;
  const samples = asArray(observationState?.samples);
  const observation = samples.at(-1) || null;
  const average = mxH2iRuntimeAverage(samples);
  let content = '<div class="empty-state">Not checked. Refresh manually to read this peer from Domestic.</div>';
  if (!leaseId) {
    content = '<div class="empty-state">Domestic WG evidence is unavailable because the lease ID was not recorded.</div>';
  } else if (observationState?.loading) {
    content = '<div class="empty-state">Reading WireGuard evidence from Domestic…</div>';
  } else if (observationState?.error) {
    content = `<div class="feedback error">Domestic WG evidence unavailable: ${escapeHtml(observationState.error)}</div>`;
  } else if (observation) {
    content = `
      <dl class="mx-h2i-topology-selection-grid">
        <div><dt>Peer on Domestic</dt><dd>${escapeHtml(observation.peerConfigured === 'yes' ? 'configured' : observation.peerConfigured === 'no' ? 'not configured' : 'not observed')}</dd></div>
        <div><dt>Latest Domestic handshake</dt><dd>${escapeHtml(mxH2iDomesticHandshake(observation.latestHandshakeEpoch))}</dd></div>
        <div><dt>Cumulative Domestic RX</dt><dd>${escapeHtml(mxH2iByteCount(observation.rxBytes))}</dd><small>WG counter on Domestic</small></div>
        <div><dt>Cumulative Domestic TX</dt><dd>${escapeHtml(mxH2iByteCount(observation.txBytes))}</dd><small>WG counter on Domestic</small></div>
        <div><dt>Domestic average RX</dt><dd>${escapeHtml(average ? mxH2iByteRate(average.rxBytesPerSecond) : 'needs two valid samples')}</dd><small>${average ? `manual ${escapeHtml(average.elapsedSeconds.toFixed(1))}s interval` : 'refresh again later; counter resets are rejected'}</small></div>
        <div><dt>Domestic average TX</dt><dd>${escapeHtml(average ? mxH2iByteRate(average.txBytesPerSecond) : 'needs two valid samples')}</dd><small>interval estimate, not endpoint or app throughput</small></div>
        <div><dt>Evidence status</dt><dd>${escapeHtml(observation.status)}</dd><small>${observation.stale ? 'server marked stale' : 'fresh Domestic command completed'}</small></div>
        <div><dt>Sampled at</dt><dd>${escapeHtml(formatTime(observation.observedAt))}</dd></div>
      </dl>
    `;
  }
  return `
    <section class="mx-h2i-topology-runtime" data-mx-h2i-topology-runtime-observation aria-live="polite">
      <div class="mx-h2i-topology-runtime-head">
        <div><strong>Domestic WireGuard evidence</strong><span>Manual, Domestic-only sample. Handshake and cumulative RX/TX do not prove the client is currently online. Average RX/TX requires two valid manual samples and is not end-to-end speed.</span></div>
        <button class="secondary-button" type="button" data-mx-h2i-topology-observe-selected="${escapeHtml(mxH2iTopologyClientNodeId(lease))}" ${!leaseId || observationState?.loading ? 'disabled' : ''}>${observationState?.loading ? 'Refreshing…' : 'Refresh WG status'}</button>
      </div>
      ${content}
    </section>
  `;
}

function renderMxH2iTopologySelectedLease(lease) {
  if (!lease) {
    return `
      <div class="mx-h2i-topology-selection-empty">
        <strong>No lease selected</strong>
        <span>Hover a 3D node for a summary, or select a node/list row to inspect its static lease record.</span>
      </div>
    `;
  }
  const observedAt = mxH2iLeaseObservedAt(lease);
  const recordUpdatedAt = mxH2iLeaseRecordUpdatedAt(lease);
  const expiresAt = mxH2iLeaseExpiryAt(lease);
  return `
    <div class="mx-h2i-topology-selection-head">
      <div>
        <span>${escapeHtml(mxH2iTopologyGroupLabel(mxH2iTopologyLeaseGroup(lease)))}</span>
        <strong>${escapeHtml(mxH2iLeaseSubject(lease))}</strong>
        <small>${escapeHtml([mxH2iLeaseAuditIdentity(lease), lease.productId, lease.leaseId || 'lease ID not recorded'].filter(Boolean).join(' · '))}</small>
      </div>
    </div>
    <dl class="mx-h2i-topology-selection-grid">
      <div><dt>Assigned IP</dt><dd>${escapeHtml(lease.leaseIp || 'not recorded')}</dd></div>
      <div><dt>Source IP</dt><dd>${escapeHtml(mxH2iLeaseSourceIp(lease))}</dd><small>enrollment / renewal HTTP source</small></div>
      <div><dt>Device</dt><dd>${escapeHtml(mxH2iLeaseDevice(lease))}</dd></div>
      <div><dt>Platform</dt><dd>${escapeHtml(mxH2iLeasePlatform(lease))}</dd></div>
      <div><dt>ProductNetwork / VIP</dt><dd>${escapeHtml(launcherProductDisplayName(lease.productId, launcherProductById(lease.productId)))}</dd><small>${escapeHtml(launcherProductById(lease.productId)?.serviceVip || 'VIP not recorded')}</small></div>
      <div><dt>Record updated</dt><dd>${escapeHtml(recordUpdatedAt ? formatTime(recordUpdatedAt) : 'not recorded')}</dd></div>
      <div><dt>Expires</dt><dd>${escapeHtml(expiresAt ? formatTime(expiresAt) : 'not recorded')}</dd></div>
      <div><dt>Online / handshake</dt><dd>${escapeHtml(observedAt ? `runtime observation ${formatTime(observedAt)}` : 'not observed')}</dd><small>no online claim from a static lease</small></div>
      <div><dt>Location / logs</dt><dd>not collected</dd><small>no client position or log telemetry</small></div>
    </dl>
    ${renderMxH2iTopologyNodeActions(lease)}
    ${renderMxH2iTopologyTrafficHistory(lease)}
    ${renderMxH2iTrafficPolicyReservation(lease)}
    ${renderMxH2iTopologyRuntimeObservation(lease)}
    ${renderMxH2iTopologyActivity(lease)}
  `;
}

function renderMxH2iTopologyActivity(lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const activityState = state.mxH2iTopologyActivity;
  const current = leaseId && activityState?.leaseId === leaseId;
  const items = current ? asArray(activityState.activity) : [];
  let content = '<div class="empty-state">Control-plane activity will load for this lease.</div>';
  if (!leaseId) {
    content = '<div class="empty-state">Control-plane activity unavailable: lease ID was not recorded.</div>';
  } else if (current && activityState.loading) {
    content = '<div class="empty-state">Loading recent control-plane activity…</div>';
  } else if (current && activityState.error) {
    content = `<div class="feedback error">Activity unavailable: ${escapeHtml(activityState.error)}</div>`;
  } else if (current && !items.length) {
    content = '<div class="empty-state">No audit event was found for this exact lease ID.</div>';
  } else if (current) {
    content = `
      <div class="mx-h2i-topology-activity-list">
        ${items.map((item) => `
          <article>
            <div><strong>${escapeHtml(item.eventType || 'control-plane event')}</strong><span>${escapeHtml(item.summary || 'No summary recorded')}</span></div>
            <small>${escapeHtml(item.createdAt ? formatTime(item.createdAt) : 'time not recorded')} · ${escapeHtml(item.siteId || 'site not recorded')} · ${escapeHtml(item.plane || 'plane not recorded')} · ${escapeHtml(item.status || 'status not recorded')}</small>
          </article>
        `).join('')}
      </div>
    `;
  }
  return `
    <section class="mx-h2i-topology-activity" data-mx-h2i-topology-activity aria-live="polite">
      <div class="mx-h2i-topology-activity-head">
        <strong>Recent control-plane audit activity</strong>
        <span>Exact lease-ID audit events · not runtime logs, traffic, handshake telemetry, or proof of online state.</span>
      </div>
      ${content}
    </section>
  `;
}

function mxH2iTopologyActivityItems(payload, leaseId) {
  const responseLeaseId = String(payload?.leaseId || '').trim();
  if (responseLeaseId !== leaseId) {
    throw new Error('Activity response lease ID did not match the selected lease.');
  }
  if (payload?.source !== 'audit-events') {
    throw new Error('Activity response did not identify the audit-event source.');
  }
  return asArray(payload?.activity).slice(0, 50);
}

function renderMxH2iTopologySelectedNode(nodeId, leases, product) {
  const normalized = String(nodeId || '').trim();
  const viewport = mxH2iTopologyWindow(leases);
  const selectedLease = viewport.rows.find((lease) => (
    mxH2iTopologyClientNodeId(lease) === normalized
  )) || null;
  if (selectedLease) return renderMxH2iTopologySelectedLease(selectedLease);
  const groupNode = mxH2iTopologyGroupNode(leases, normalized);
  if (groupNode) {
    const groupProduct = launcherProductById(groupNode.productId);
    const groupProductName = launcherProductDisplayName(groupNode.productId, groupProduct);
    const groupViewport = mxH2iTopologyWindow(asArray(leases).filter((lease) => mxH2iTopologyProductId(lease) === groupNode.productId), {
      ...state.mxH2iTopologyView,
      identity: groupNode.group,
      page: 1
    });
    return `
      <div class="mx-h2i-topology-selection-head">
        <div>
          <span>Identity aggregate</span>
          <strong>${escapeHtml(groupProductName)} · ${escapeHtml(mxH2iTopologyGroupLabel(groupNode.group))}</strong>
          <small>${escapeHtml(String(groupViewport.filteredCount))} matched static lease records · ${escapeHtml(String(groupViewport.matched.machineCount))} device identities (best effort)</small>
        </div>
        <button class="primary-button" type="button" data-mx-h2i-topology-apply-group="${escapeHtml(normalized)}">Filter to this product and group</button>
      </div>
      <div class="mx-h2i-static-data-notice" role="note">
        <strong>Aggregate, not a live network node</strong>
        <span>This node groups the current topology search results. Online state, handshake health, client location, and logs are not collected here.</span>
      </div>
    `;
  }
  if (normalized.startsWith('product:')) {
    const productId = normalized.slice('product:'.length);
    const selectedProduct = launcherProductById(productId);
    if (!selectedProduct || selectedProduct.mode !== 'standalone') return renderMxH2iTopologySelectedLease(null);
    const productLeases = asArray(leases).filter((lease) => mxH2iTopologyProductId(lease) === productId);
    return `
      <div class="mx-h2i-topology-selection-head">
        <div>
          <span>Standalone ProductNetwork</span>
          <strong>${escapeHtml(launcherProductDisplayName(productId, selectedProduct))}</strong>
          <small>${escapeHtml(productId)} · VIP ${escapeHtml(selectedProduct.serviceVip || 'not recorded')} · ${escapeHtml(String(productLeases.length))} lease records</small>
        </div>
        <button class="primary-button" type="button" data-mx-h2i-topology-select-product="${escapeHtml(productId)}">Filter to this ProductNetwork</button>
      </div>
      <div class="mx-h2i-static-data-notice" role="note">
        <strong>Product VIP ≠ client lease IP</strong>
        <span>The VIP is the product-level service address. Each client instance keeps its own assigned lease IP.</span>
      </div>
    `;
  }
  if (normalized === 'domestic' || normalized === 'internal') {
    const domestic = normalized === 'domestic';
    const label = domestic ? 'Domestic' : 'Internal';
    const selectedProduct = product || launcherNetworkSelectedProduct();
    const address = domestic
      ? selectedProduct?.domesticGatewayIp || MX_DOMESTIC_RELAY_IP
      : selectedProduct?.internalControlIp || MX_INTERNAL_DNS_IP;
    return `
      <div class="mx-h2i-topology-selection-head">
        <div>
          <span>Static topology role</span>
          <strong>${label}</strong>
          <small>${escapeHtml(address)} · ${domestic ? 'relay path' : 'control / service plane'}</small>
        </div>
        ${domestic ? '<button class="primary-button" type="button" data-mx-h2i-topology-open-domestic>Open Domestic setup</button>' : (selectedProduct ? '<button class="primary-button" type="button" data-mx-h2i-topology-open-product>Open product settings</button>' : '')}
      </div>
      <div class="mx-h2i-static-data-notice" role="note">
        <strong>Runtime state not collected</strong>
        <span>This diagram records the configured path role only. It does not prove reachability, tunnel health, traffic, location, or logs.</span>
      </div>
    `;
  }
  return renderMxH2iTopologySelectedLease(null);
}

function renderMxH2iTopologyFallback(leases, product) {
  const viewport = mxH2iTopologyWindow(leases);
  const products = product ? [product] : launcherNetworkStandaloneProducts();
  return `
    <div class="mx-h2i-topology-fallback" data-mx-h2i-topology-fallback>
      <div class="mx-h2i-topology-selection" data-mx-h2i-topology-selection aria-live="polite">
        ${renderMxH2iTopologySelectedNode(state.mxH2iTopologyView.selectedNodeId, leases, product)}
      </div>
      <div class="mx-h2i-topology-fallback-head">
        <strong>Accessible lease window</strong>
        <span>${viewport.rangeStart}-${viewport.rangeEnd} of ${viewport.filteredCount} matched · ${viewport.totalCount} total active lease records</span>
      </div>
      <div class="mx-h2i-topology-paths" aria-label="Launcher Network topology static lease window">
        ${viewport.rows.map((lease) => {
          const leaseKey = mxH2iLeaseDrawerKey(lease);
          const selected = leaseKey === state.mxH2iTopologyView.selectedLeaseKey;
          return `
            <button type="button" data-mx-h2i-topology-node="${escapeHtml(mxH2iTopologyClientNodeId(lease))}" data-mx-h2i-topology-lease="${escapeHtml(leaseKey)}" aria-pressed="${selected ? 'true' : 'false'}">
              <span><strong>${escapeHtml(mxH2iLeaseSubject(lease))}</strong><small>${escapeHtml(mxH2iTopologyGroupLabel(mxH2iTopologyLeaseGroup(lease)))}</small></span>
              <span><strong>${escapeHtml(lease.leaseIp || 'not recorded')}</strong><small>assigned IP</small></span>
              <span><strong>${escapeHtml(mxH2iLeaseDevice(lease))}</strong><small>${escapeHtml(mxH2iLeasePlatform(lease))}</small></span>
            </button>
          `;
        }).join('') || '<div class="empty-state">No static active lease matches this topology filter.</div>'}
      </div>
      <div class="mx-h2i-topology-window-pagination" aria-label="Topology lease window pagination">
        <button class="secondary-button" type="button" data-mx-h2i-topology-page="previous" ${viewport.page <= 1 ? 'disabled' : ''}>Previous ${MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE}</button>
        <span data-mx-h2i-topology-page-label tabindex="-1">Page ${viewport.page} of ${viewport.totalPages}</span>
        <button class="secondary-button" type="button" data-mx-h2i-topology-page="next" ${viewport.page >= viewport.totalPages ? 'disabled' : ''}>Next ${MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE}</button>
      </div>
      <div class="mx-h2i-topology-route-summary">
        ${products.map((item) => `
          <button type="button" data-mx-h2i-topology-node="${escapeHtml(`product:${item.productId}`)}" aria-pressed="${state.mxH2iTopologyView.selectedNodeId === `product:${item.productId}` ? 'true' : 'false'}"><strong>${escapeHtml(launcherProductDisplayName(item.productId, item))}</strong><small>${escapeHtml(item.serviceVip || 'VIP not recorded')} · product-level service VIP</small></button>
        `).join('')}
        <button type="button" data-mx-h2i-topology-node="domestic" aria-pressed="${state.mxH2iTopologyView.selectedNodeId === 'domestic' ? 'true' : 'false'}"><strong>Domestic</strong><small>${escapeHtml(product?.domesticGatewayIp || MX_DOMESTIC_RELAY_IP)} · shared relay fabric, product CIDRs remain isolated</small></button>
        <button type="button" data-mx-h2i-topology-node="internal" aria-pressed="${state.mxH2iTopologyView.selectedNodeId === 'internal' ? 'true' : 'false'}"><strong>Internal</strong><small>${escapeHtml(product?.internalControlIp || MX_INTERNAL_DNS_IP)} · shared control/service plane</small></button>
      </div>
    </div>
  `;
}

function renderMxH2iTopologyExplorer(leases, product, options = {}) {
  const leaseDataAvailable = options.leaseDataAvailable !== false;
  if (!leaseDataAvailable) {
    return `
      <section id="mx-h2i-topology" class="mx-h2i-operations-panel" aria-labelledby="mx-h2i-topology-title">
        <div class="mx-h2i-operations-head">
          <div>
            <span class="site-kind">3D Topology</span>
            <h4 id="mx-h2i-topology-title">Client lease → ProductNetwork / VIP → Domestic → Internal</h4>
            <p>Lease inventory is unavailable, so no topology is inferred or rendered.</p>
          </div>
          <span class="health-chip" data-health="unknown" data-mx-h2i-topology-status>DATA UNAVAILABLE</span>
        </div>
        <div class="mx-h2i-topology-fallback" data-mx-h2i-topology-fallback>
          <div class="empty-state">Topology data could not be loaded. Refresh data before interpreting client, Domestic, or Internal paths.</div>
        </div>
      </section>
    `;
  }
  const viewport = mxH2iTopologyWindow(leases);
  const topologyProducts = product ? [product] : asArray(options.products);
  state.mxH2iTopologyView.page = viewport.page;
  const selectedNodeId = String(state.mxH2iTopologyView.selectedNodeId || '');
  const selectedClientVisible = viewport.rows.some((lease) => (
    mxH2iTopologyClientNodeId(lease) === selectedNodeId
  ));
  const selectedGroupVisible = selectedNodeId.startsWith('group:')
    && Boolean(mxH2iTopologyGroupNode(leases, selectedNodeId));
  const selectedProductVisible = selectedNodeId.startsWith('product:')
    && topologyProducts.some((item) => `product:${item.productId}` === selectedNodeId);
  if (selectedNodeId && !selectedClientVisible && !selectedGroupVisible && !selectedProductVisible && !['domestic', 'internal'].includes(selectedNodeId)) {
    state.mxH2iTopologyView.selectedNodeId = null;
    state.mxH2iTopologyView.selectedLeaseKey = null;
  }
  const summary = viewport.all;
  return `
    <section id="mx-h2i-topology" class="mx-h2i-operations-panel" aria-labelledby="mx-h2i-topology-title">
      <div class="mx-h2i-operations-head">
        <div>
          <span class="site-kind">Interactive static-lease topology</span>
          <h4 id="mx-h2i-topology-title">Client leases → product-scoped identities → ProductNetwork / VIP → Domestic → Internal</h4>
          <p>Each 3D client node is one static lease record, not one physical machine. The scene renders one ${MX_H2I_TOPOLOGY_NODE_WINDOW_SIZE}-lease window at a time. Search, filter, and page cover all active lease records.</p>
        </div>
        <span class="health-chip" data-health="ready" data-mx-h2i-topology-status>INITIALIZING</span>
      </div>
      <div class="mx-h2i-topology-metrics" aria-label="Launcher Network topology inventory summary">
        <span><strong>${escapeHtml(String(summary.machineCount))}</strong><small>device identities (best effort) · ${escapeHtml(String(summary.leaseCount))} active lease records</small></span>
        <button type="button" data-group="employee" data-mx-h2i-topology-filter-group="employee"><strong>${escapeHtml(String(summary.groups.employee))}</strong><small>employee · password</small></button>
        <button type="button" data-group="feishu" data-mx-h2i-topology-filter-group="feishu"><strong>${escapeHtml(String(summary.groups.feishu))}</strong><small>employee · Feishu</small></button>
        <button type="button" data-group="anonymous" data-mx-h2i-topology-filter-group="anonymous"><strong>${escapeHtml(String(summary.groups.anonymous))}</strong><small>anonymous</small></button>
      </div>
      <div class="mx-h2i-topology-toolbar" role="group" aria-label="Topology controls">
        <input type="search" value="${escapeHtml(state.mxH2iTopologyView.query)}" data-mx-h2i-topology-query placeholder="Search user, product, assigned/source IP, device, platform…" aria-label="Search Launcher Network topology leases" />
        <select data-mx-h2i-topology-identity aria-label="Filter topology by identity group">
          <option value="all" ${state.mxH2iTopologyView.identity === 'all' ? 'selected' : ''}>All identity groups</option>
          <option value="employee" ${state.mxH2iTopologyView.identity === 'employee' ? 'selected' : ''}>Employee · Password</option>
          <option value="feishu" ${state.mxH2iTopologyView.identity === 'feishu' ? 'selected' : ''}>Employee · Feishu</option>
          <option value="anonymous" ${state.mxH2iTopologyView.identity === 'anonymous' ? 'selected' : ''}>Anonymous</option>
        </select>
        <button class="secondary-button" type="button" data-mx-h2i-topology-camera="reset">Reset view</button>
        <button class="secondary-button" type="button" data-mx-h2i-topology-camera="fit">Fit window</button>
        <button class="secondary-button" type="button" data-mx-h2i-topology-labels aria-pressed="${state.mxH2iTopologyView.labelsVisible ? 'true' : 'false'}">${state.mxH2iTopologyView.labelsVisible ? 'Hide labels' : 'Show labels'}</button>
      </div>
      <div class="mx-h2i-topology-filter-summary" aria-live="polite">
        Showing ${viewport.rangeStart}-${viewport.rangeEnd} of ${viewport.filteredCount} matched active lease records · ${viewport.matched.machineCount} matched device identities (best effort) · page ${viewport.page}/${viewport.totalPages}
      </div>
      <div class="mx-h2i-topology-layout">
        <div class="mx-h2i-topology-stage">
          <canvas data-mx-h2i-topology-canvas tabindex="0" aria-label="Interactive Launcher Network static lease topology. Drag to rotate, Shift-drag or right-drag to pan, wheel to zoom, and use arrow or plus/minus keys."></canvas>
          <div class="mx-h2i-topology-tooltip" data-mx-h2i-topology-tooltip hidden></div>
          <div class="mx-h2i-topology-traffic-legend">Selected path snapshot · ↓ Domestic TX / client download · ↑ Domestic RX / client upload</div>
          <div class="mx-h2i-topology-overlay" aria-hidden="true">
            <span>LEASES</span><span>PRODUCT IDENTITIES</span><span>PRODUCT VIP / DOMESTIC</span><span>INTERNAL</span>
          </div>
          <p class="mx-h2i-topology-help">Static control-plane leases only · drag rotate · Shift/right drag pan · wheel zoom · click node select</p>
        </div>
        ${renderMxH2iTopologyFallback(leases, product)}
      </div>
    </section>
  `;
}

function renderStandaloneAnonymousPolicy(product, options = {}) {
  const productId = normalizeLauncherProductId(product?.productId || options.productId || MX_H2I_PRODUCT_ID);
  const displayName = launcherProductDisplayName(productId, product);
  const policy = anonymousEnrollmentPolicyForProduct(product);
  const visibility = anonymousUiVisibilityForProduct(product);
  const busy = state.anonymousPolicyBusyProductId === productId;
  const unavailable = options.unavailable === true;
  const disabled = busy || unavailable;
  const feedback = state.anonymousPolicyFeedback?.productId === productId
    ? state.anonymousPolicyFeedback
    : null;
  const sectionId = options.sectionId || 'standalone-anonymous-policy';
  const description = options.description
    || `This saves only ${displayName} ProductNetwork policy (${productId}). Embed apps inherit their standalone channel and cannot edit its policy from an embed detail.`;
  return `
    <section id="${escapeHtml(sectionId)}" class="mx-h2i-operations-panel standalone-anonymous-policy" aria-labelledby="${escapeHtml(`${sectionId}-title`)}">
      <div class="mx-h2i-operations-head">
        <div>
          <span class="site-kind">Product-scoped governance</span>
          <h4 id="${escapeHtml(`${sectionId}-title`)}">Anonymous enrollment policy</h4>
          <p>${escapeHtml(description)}</p>
        </div>
        <span class="health-chip" data-health="${unavailable ? 'unknown' : policy === 'enabled' ? 'passed' : policy === 'drain' ? 'ready' : 'blocked'}">${unavailable ? 'unavailable' : escapeHtml(policy)}</span>
      </div>
      <div class="standalone-anonymous-policy-grid" data-standalone-anonymous-policy-product="${escapeHtml(productId)}">
        <label>
          <span>Enrollment policy</span>
          <select data-standalone-anonymous-policy ${disabled ? 'disabled' : ''}>
            <option value="enabled" ${policy === 'enabled' ? 'selected' : ''}>enabled · allow new anonymous enroll</option>
            <option value="drain" ${policy === 'drain' ? 'selected' : ''}>drain · deny new enroll; capable existing lease may renew</option>
            <option value="disabled" ${policy === 'disabled' ? 'selected' : ''}>disabled · deny anonymous enroll</option>
          </select>
        </label>
        <label>
          <span>Client UI visibility</span>
          <select data-standalone-anonymous-visibility ${disabled ? 'disabled' : ''}>
            <option value="primary" ${visibility === 'primary' ? 'selected' : ''}>primary</option>
            <option value="advanced" ${visibility === 'advanced' ? 'selected' : ''}>advanced${productId === MX_H2I_PRODUCT_ID ? ' · MX-H2I default' : ''}</option>
            <option value="hidden" ${visibility === 'hidden' ? 'selected' : ''}>hidden</option>
          </select>
        </label>
        <button class="primary-button" type="button" data-standalone-anonymous-policy-save data-product-id="${escapeHtml(productId)}" ${disabled ? 'disabled' : ''}>${busy ? 'Saving policy' : unavailable ? 'Policy data unavailable' : `Save ${escapeHtml(displayName)} policy`}</button>
      </div>
      ${unavailable ? `<div class="feedback error">${escapeHtml(options.unavailableMessage || 'The registered ProductNetwork could not be loaded. Refresh before changing this policy.')}</div>` : ''}
      <div class="standalone-anonymous-policy-warning" role="note">
        <strong>No automatic peer removal</strong>
        <span>Changing enabled, drain, disabled, or UI visibility does not release leases, delete peers, disconnect clients, or alter employee enrollment. In drain, only a capability-authenticated existing anonymous lease may renew.</span>
      </div>
      ${feedback ? `<p class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</p>` : ''}
    </section>
  `;
}

function mxH2iBlockedUserAccessRows(productId = launcherNetworkSelectedProductId()) {
  if (!productId || productId === LAUNCHER_NETWORK_ALL_PRODUCTS) return [];
  return asArray(launcherNetworkProductUserAccess(productId)?.blockedUsers)
    .filter((item) => item?.blocked === true && item?.userId)
    .slice()
    .sort((left, right) => String(left.displayName || left.account || left.userId)
      .localeCompare(String(right.displayName || right.account || right.userId)));
}

function renderMxH2iBlockedUsersPanel(productId) {
  if (!productId || productId === LAUNCHER_NETWORK_ALL_PRODUCTS) return '';
  const product = launcherProductById(productId);
  const displayName = launcherProductDisplayName(productId, product);
  const blockedUsers = mxH2iBlockedUserAccessRows(productId);
  const accessError = launcherNetworkProductUserAccessError(productId);
  const accessLoading = launcherNetworkProductUserAccessLoading(productId);
  const inventoryAvailable = !accessError && Boolean(launcherNetworkProductUserAccess(productId));
  return `
    <section id="mx-h2i-banned-users" class="mx-h2i-operations-panel mx-h2i-banned-users" aria-labelledby="mx-h2i-banned-users-title">
      <div class="mx-h2i-operations-head">
        <div>
          <span class="site-kind">Product-scoped access</span>
          <h4 id="mx-h2i-banned-users-title">Banned from ${escapeHtml(displayName)}</h4>
          <p>These users are blocked only from ProductNetwork <code>${escapeHtml(productId)}</code>. They remain visible after their active product leases are released, so an operator can inspect and unban them without database access.</p>
        </div>
        <span class="mx-h2i-filter-count">${accessLoading ? 'loading inventory' : inventoryAvailable ? `${escapeHtml(String(blockedUsers.length))} banned` : 'inventory unavailable'}</span>
      </div>
      ${accessError ? `<div class="feedback error">Banned-user inventory unavailable: ${escapeHtml(accessError)}</div>` : ''}
      <div class="mx-h2i-banned-user-list">
        ${blockedUsers.map((access) => `
          <button class="mx-h2i-banned-user-row" type="button" data-mx-h2i-blocked-user-open="${escapeHtml(access.userId)}" data-product-id="${escapeHtml(productId)}">
            <span><strong>${escapeHtml(access.displayName || access.account || access.userId)}</strong><small>${escapeHtml(access.account || access.userId)}</small></span>
            <span><strong>${escapeHtml(access.lastLease?.leaseIp || 'no active lease')}</strong><small>${escapeHtml(access.lastLease?.deviceLabel || access.lastLease?.deviceId || 'last device not recorded')}</small></span>
            <span><strong>${escapeHtml(displayName)} banned</strong><small>Other ProductNetworks unaffected · open to unban</small></span>
          </button>
        `).join('') || `<div class="empty-state">${accessLoading ? `Loading ${escapeHtml(displayName)} banned-user inventory…` : inventoryAvailable ? `No user is currently banned from ${escapeHtml(displayName)}.` : 'Banned-user inventory has not loaded.'}</div>`}
      </div>
    </section>
  `;
}

function renderLauncherNetworkProductScope(products, leases, selectedProductId) {
  const vipCounts = new Map();
  for (const product of asArray(products)) {
    const vip = String(product?.serviceVip || '').trim();
    if (vip) vipCounts.set(vip, (vipCounts.get(vip) || 0) + 1);
  }
  return `
    <section class="launcher-network-product-scope" aria-label="Standalone ProductNetwork filter">
      ${asArray(products).map((product) => {
        const productId = product.productId;
        const count = asArray(leases).filter((lease) => mxH2iTopologyProductId(lease) === productId).length;
        const selected = selectedProductId === productId;
        const vip = String(product.serviceVip || '').trim();
        const vipConflict = Boolean(vip && vipCounts.get(vip) > 1);
        return `
          <button type="button" data-launcher-network-product-select="${escapeHtml(productId)}" aria-pressed="${selected ? 'true' : 'false'}">
            <span><strong>${escapeHtml(launcherProductDisplayName(productId, product))}</strong><small>${escapeHtml(productId)}</small></span>
            <span><strong>${escapeHtml(product.serviceVip || 'VIP not recorded')}</strong><small>${vipConflict ? 'VIP conflict · verify registry' : 'ProductNetwork VIP'}</small></span>
            <span><strong>${escapeHtml(String(count))}</strong><small>active lease records in current inventory</small></span>
          </button>
        `;
      }).join('') || '<div class="empty-state">No standalone ProductNetwork is registered.</div>'}
    </section>
  `;
}

function renderMxH2iOperationsScreen(product, leases, options = {}) {
  const leaseDataAvailable = options.leaseDataAvailable !== false;
  const activeLeases = asArray(leases);
  const products = asArray(options.products);
  const productId = options.productId || product?.productId || LAUNCHER_NETWORK_ALL_PRODUCTS;
  const allProducts = productId === LAUNCHER_NETWORK_ALL_PRODUCTS;
  const displayName = allProducts ? 'All standalone products' : launcherProductDisplayName(productId, product);
  const employeeLeases = activeLeases.filter((lease) => mxH2iTopologyLeaseGroup(lease) === 'employee');
  const feishuLeases = activeLeases.filter((lease) => mxH2iTopologyLeaseGroup(lease) === 'feishu');
  const anonymousLeases = activeLeases.filter((lease) => mxH2iLeaseIdentityGroup(lease) === 'anonymous');
  const sourceIpCount = activeLeases.filter((lease) => mxH2iLeaseSourceIp(lease) !== 'not recorded').length;
  const blockedUserCount = allProducts ? null : mxH2iBlockedUserAccessRows(productId).length;
  const blockedUserLoading = !allProducts && launcherNetworkProductUserAccessLoading(productId);
  const blockedUserDataAvailable = !allProducts
    && !launcherNetworkProductUserAccessError(productId)
    && Boolean(launcherNetworkProductUserAccess(productId));
  const leasePage = mxH2iLeasePage(activeLeases, state.mxH2iLeaseFilter);
  const requesterApps = [...new Set(activeLeases.map((lease) => String(lease?.appId || '').trim()).filter(Boolean))].sort();
  return `
    <nav class="mx-h2i-local-nav" aria-label="Launcher Network sections">
      <a href="#mx-h2i-lease-overview">Overview</a>
      <a href="#mx-h2i-topology">Topology</a>
      <a href="#mx-h2i-connections">Connections</a>
      ${allProducts ? '' : '<a href="#mx-h2i-banned-users">Banned users</a><a href="#mx-h2i-policy">Anonymous policy</a>'}
    </nav>

    ${renderLauncherNetworkProductScope(products, launcherNetworkActiveLeases(LAUNCHER_NETWORK_ALL_PRODUCTS), productId)}

    <section id="mx-h2i-lease-overview" class="mx-h2i-operations-panel" aria-labelledby="mx-h2i-lease-overview-title">
      <div class="mx-h2i-operations-head">
        <div>
          <span class="site-kind">${escapeHtml(displayName)} · Launcher Network</span>
          <h4 id="mx-h2i-lease-overview-title">ProductNetwork lease control surface</h4>
          <p>Active lease records are control-plane allocations. They are not proof of a live WireGuard session or a currently online client.</p>
        </div>
        <span class="health-chip" data-health="${leaseDataAvailable ? 'ready' : 'unknown'}">${leaseDataAvailable ? 'STATIC DATA' : 'DATA UNAVAILABLE'}</span>
      </div>
      ${leaseDataAvailable ? '' : `<div class="feedback error">Lease inventory unavailable: ${escapeHtml(state.launcherLeasesError || 'Launcher ProductNetwork data has not loaded.')}</div>`}
      <div class="mx-h2i-lease-metrics">
        <span><strong>${leaseDataAvailable ? escapeHtml(String(activeLeases.length)) : '—'}</strong><small>active lease records</small></span>
        <span><strong>${leaseDataAvailable ? escapeHtml(String(employeeLeases.length)) : '—'}</strong><small>password employees</small></span>
        <span><strong>${leaseDataAvailable ? escapeHtml(String(feishuLeases.length)) : '—'}</strong><small>Feishu employees</small></span>
        <span><strong>${leaseDataAvailable ? escapeHtml(String(anonymousLeases.length)) : '—'}</strong><small>anonymous</small></span>
        <span><strong>${leaseDataAvailable ? escapeHtml(String(sourceIpCount)) : '—'}</strong><small>source IP recorded</small></span>
        <span><strong>${allProducts ? escapeHtml(String(products.length)) : blockedUserDataAvailable ? escapeHtml(String(blockedUserCount)) : '—'}</strong><small>${allProducts ? 'standalone ProductNetworks' : blockedUserLoading ? 'loading ban inventory' : blockedUserDataAvailable ? `${escapeHtml(displayName)} banned users` : 'ban inventory unavailable'}</small></span>
      </div>
      <div class="mx-h2i-static-data-notice" role="note">
        <strong>Static lease ≠ real-time online</strong>
        <span>sourceIp is the most recent enrollment or renewal HTTP source IP, not a WireGuard endpoint. “Last seen” remains not observed until runtime telemetry exists.</span>
      </div>
      <div class="product-network-actions">
        <button class="secondary-button" type="button" data-selected-app-domestic>Domestic Setup</button>
      </div>
    </section>

    ${renderMxH2iTopologyExplorer(activeLeases, product, { leaseDataAvailable, products, productId })}

    <section id="mx-h2i-connections" class="mx-h2i-operations-panel" aria-labelledby="mx-h2i-connections-title">
      <div class="mx-h2i-operations-head">
        <div>
          <span class="site-kind">Lease inventory</span>
          <h4 id="mx-h2i-connections-title">Detailed client lease records</h4>
          <p>Filter static active leases by identity, user, ProductNetwork, requester app, IP, device, platform, or lease ID.</p>
        </div>
        <span class="mx-h2i-filter-count" data-mx-h2i-filter-count>${leaseDataAvailable ? escapeHtml(mxH2iLeasePageSummary(leasePage)) : 'Lease inventory unavailable'}</span>
      </div>
      <div class="mx-h2i-lease-filters">
        <input type="search" data-mx-h2i-lease-query value="${escapeHtml(state.mxH2iLeaseFilter.query)}" placeholder="Search user, product, source/assigned IP, device…" aria-label="Search Launcher Network leases" />
        <select data-mx-h2i-lease-identity aria-label="Filter Launcher Network leases by identity">
          <option value="all" ${state.mxH2iLeaseFilter.identity === 'all' ? 'selected' : ''}>All identities</option>
          <option value="employee" ${state.mxH2iLeaseFilter.identity === 'employee' ? 'selected' : ''}>Employee · Password</option>
          <option value="feishu" ${state.mxH2iLeaseFilter.identity === 'feishu' ? 'selected' : ''}>Employee · Feishu</option>
          <option value="anonymous" ${state.mxH2iLeaseFilter.identity === 'anonymous' ? 'selected' : ''}>Anonymous</option>
        </select>
        <select data-mx-h2i-lease-app aria-label="Filter Launcher Network leases by requesting app">
          <option value="all" ${state.mxH2iLeaseFilter.app === 'all' ? 'selected' : ''}>All requester apps</option>
          ${requesterApps.map((appId) => `<option value="${escapeHtml(appId)}" ${state.mxH2iLeaseFilter.app === appId ? 'selected' : ''}>${escapeHtml(appId)}</option>`).join('')}
        </select>
      </div>
      <div class="mx-h2i-lease-table-wrap">
        <table class="mx-h2i-lease-table">
          <thead><tr><th>Identity / user</th><th>Source IP</th><th>Assigned IP</th><th>Device</th><th>Platform</th><th>Last seen / record</th><th>Expiry / status</th></tr></thead>
          <tbody data-mx-h2i-lease-body>
            ${leasePage.rows.map((lease) => renderMxH2iLeaseTableRow(lease)).join('')}
          </tbody>
        </table>
        <div class="empty-state" data-mx-h2i-filter-empty ${leasePage.filteredCount ? 'hidden' : ''}>${leaseDataAvailable ? 'No active ProductNetwork lease record matches this filter.' : 'Lease inventory could not be loaded. Refresh data before acting on a connection.'}</div>
      </div>
      <div class="mx-h2i-lease-pagination" aria-label="Launcher Network lease table pagination">
        <button class="secondary-button" type="button" data-mx-h2i-lease-page="previous" ${leasePage.page <= 1 ? 'disabled' : ''}>Previous 100</button>
        <span data-mx-h2i-page-label>Page ${escapeHtml(String(leasePage.page))} of ${escapeHtml(String(leasePage.totalPages))}</span>
        <button class="secondary-button" type="button" data-mx-h2i-lease-page="next" ${leasePage.page >= leasePage.totalPages ? 'disabled' : ''}>Next 100</button>
      </div>
    </section>

    ${allProducts ? `
      <section class="mx-h2i-operations-panel launcher-network-all-safety" role="note">
        <strong>All products is read-only for governance</strong>
        <span>Select one ProductNetwork before changing anonymous admission or user access. This prevents an MX-H2I action from affecting Luopan, or vice versa.</span>
      </section>
    ` : renderMxH2iBlockedUsersPanel(productId)}

    ${allProducts ? '' : renderStandaloneAnonymousPolicy(product, {
      sectionId: 'mx-h2i-policy',
      description: `This saves only ${displayName} ProductNetwork policy (${productId}). Every other standalone ProductNetwork keeps its own value.`,
      unavailable: options.productDataAvailable === false,
      unavailableMessage: state.launcherProductsError || `The registered ${displayName} ProductNetwork is unavailable.`
    })}
  `;
}

function renderMxH2iDashboard(product, leases) {
  const products = launcherNetworkStandaloneProducts();
  const productId = launcherNetworkSelectedProductId();
  const allProducts = productId === LAUNCHER_NETWORK_ALL_PRODUCTS;
  const registeredProduct = allProducts ? null : launcherProductById(productId);
  const displayName = allProducts ? 'All standalone products' : launcherProductDisplayName(productId, registeredProduct);
  const productDataAvailable = !state.launcherProductsError && (allProducts ? products.length > 0 : Boolean(registeredProduct));
  const leaseDataAvailable = productDataAvailable && !state.launcherLeasesError;
  const policy = productDataAvailable ? anonymousEnrollmentPolicyForProduct(registeredProduct) : null;
  const policyBusy = !allProducts && state.anonymousPolicyBusyProductId === productId;
  const quickTarget = !allProducts && policy ? (policy === 'disabled' ? 'enabled' : 'disabled') : null;
  const quickConfirmation = state.mxH2iAnonymousQuickConfirmation;
  const confirmationMatches = quickConfirmation?.productId === productId && quickConfirmation?.targetPolicy === quickTarget;
  const policyFeedback = !allProducts && state.anonymousPolicyFeedback?.productId === productId
    ? state.anonymousPolicyFeedback
    : null;
  const policyLabel = allProducts
    ? `${products.length} standalone ProductNetworks`
    : !policy
    ? 'Anonymous policy unavailable'
    : policy === 'enabled'
    ? 'Anonymous enroll enabled'
    : policy === 'drain'
      ? 'Anonymous enroll draining'
      : 'Anonymous enroll disabled';
  return `
    <section class="mx-h2i-dashboard" aria-labelledby="mx-h2i-dashboard-title" data-launcher-network-product="${escapeHtml(productId)}">
      <header class="mx-h2i-dashboard-hero">
        <div class="mx-h2i-dashboard-title">
          <span class="site-kind">Launcher Network Control Room</span>
          <h3 id="mx-h2i-dashboard-title">Connections &amp; Network Operations</h3>
          <p>以 standalone ProductNetwork 为边界查看 lease、VIP、客户端拓扑和产品级准入。MX-H2I 与 Luopan 的策略和 lease 严格隔离。</p>
          <label class="launcher-network-product-filter">
            <span>ProductNetwork</span>
            <select data-launcher-network-product-filter aria-label="Filter Launcher Network by standalone ProductNetwork">
              <option value="${LAUNCHER_NETWORK_ALL_PRODUCTS}" ${allProducts ? 'selected' : ''}>All standalone products</option>
              ${products.map((item) => `<option value="${escapeHtml(item.productId)}" ${item.productId === productId ? 'selected' : ''}>${escapeHtml(launcherProductDisplayName(item.productId, item))} · ${escapeHtml(item.productId)} · VIP ${escapeHtml(item.serviceVip || 'not recorded')}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="mx-h2i-dashboard-status" aria-label="Launcher Network dashboard status">
          <span><strong>${leaseDataAvailable ? escapeHtml(String(asArray(leases).length)) : '—'}</strong><small>${leaseDataAvailable ? 'active lease records' : 'lease data unavailable'}</small></span>
          <span data-policy="${escapeHtml(policy || (allProducts ? 'multiple' : 'unavailable'))}"><strong>${escapeHtml(policyLabel)}</strong><small>${allProducts ? 'select one product to manage policy' : `${productId} only`}</small></span>
        </div>
        <div class="action-row mx-h2i-dashboard-actions">
          <button class="primary-button" type="button" data-mx-h2i-jump="connections">Open connections</button>
          ${allProducts ? '' : `
            <button class="secondary-button" type="button" data-mx-h2i-jump="policy">Anonymous policy</button>
            <button class="${quickTarget === 'disabled' ? 'secondary-button danger-button' : 'secondary-button'}" type="button" ${quickTarget ? `data-mx-h2i-anonymous-quick-request="${escapeHtml(quickTarget)}" data-product-id="${escapeHtml(productId)}"` : ''} ${policyBusy || !productDataAvailable ? 'disabled' : ''}>${!quickTarget ? 'Anonymous policy unavailable' : quickTarget === 'disabled' ? `Disable ${escapeHtml(displayName)} anonymous login` : `Enable ${escapeHtml(displayName)} anonymous login`}</button>
            <button class="secondary-button" type="button" data-mx-h2i-open-product data-product-id="${escapeHtml(productId)}">Product settings</button>
          `}
          <button class="secondary-button" type="button" data-mx-h2i-refresh-dashboard>Refresh data</button>
        </div>
        ${quickTarget && confirmationMatches ? `
          <div class="mx-h2i-quick-policy-confirmation" role="alert">
            <div>
              <strong>Confirm ${escapeHtml(quickTarget)} for ${escapeHtml(displayName)} anonymous login?</strong>
              <span>This writes only ProductNetwork <code>${escapeHtml(productId)}</code>; every other product remains unchanged. Existing leases and WireGuard peers are not removed by this switch.</span>
            </div>
            <button class="${quickTarget === 'disabled' ? 'secondary-button danger-button' : 'primary-button'}" type="button" data-mx-h2i-anonymous-quick-confirm="${escapeHtml(quickTarget)}" data-product-id="${escapeHtml(productId)}" ${policyBusy ? 'disabled' : ''}>${policyBusy ? 'Saving…' : `Confirm ${escapeHtml(quickTarget)}`}</button>
            <button class="secondary-button" type="button" data-mx-h2i-anonymous-quick-cancel ${policyBusy ? 'disabled' : ''}>Cancel</button>
          </div>
        ` : ''}
        ${productDataAvailable && leaseDataAvailable ? '' : `<div class="feedback error mx-h2i-dashboard-feedback">${escapeHtml(state.launcherProductsError || state.launcherLeasesError || 'Registered standalone ProductNetwork data has not loaded. Refresh before interpreting connections or changing policy state.')}</div>`}
        ${policyFeedback ? `<div class="feedback ${escapeHtml(policyFeedback.kind || 'info')} mx-h2i-dashboard-feedback">${escapeHtml(policyFeedback.message || '')}</div>` : ''}
      </header>
      ${renderMxH2iOperationsScreen(registeredProduct, leases, { products, productId, productDataAvailable, leaseDataAvailable })}
    </section>
  `;
}

function selectLauncherNetworkProduct(productId) {
  const normalized = String(productId || '').trim().toLowerCase();
  const allowed = normalized === LAUNCHER_NETWORK_ALL_PRODUCTS
    || launcherNetworkStandaloneProducts().some((product) => product.productId === normalized);
  state.launcherNetworkProductFilter = allowed ? normalized : LAUNCHER_NETWORK_ALL_PRODUCTS;
  state.mxH2iLeaseFilter.page = 1;
  state.mxH2iLeaseFilter.app = 'all';
  state.mxH2iTopologyView.page = 1;
  state.mxH2iTopologyView.selectedLeaseKey = null;
  state.mxH2iTopologyView.selectedNodeId = null;
  state.mxH2iTopologyActivity.requestSequence += 1;
  state.mxH2iTopologyActivity.leaseId = null;
  state.mxH2iTopologyActivity.activity = [];
  resetMxH2iTopologyRuntimeObservation();
  resetMxH2iTopologyTrafficHistory();
  state.mxH2iAnonymousQuickConfirmation = null;
  closeMxH2iLeaseDrawer({ restoreFocus: false });
  disposeMxH2iTopology();
  if (state.launcherNetworkProductFilter !== LAUNCHER_NETWORK_ALL_PRODUCTS) {
    void ensureLauncherProductUserAccess(state.launcherNetworkProductFilter);
  }
}

function bindMxH2iDashboardControls(root, leases, product) {
  bindMxH2iOperationsControls(root, leases);
  bindStandaloneAnonymousPolicyControls(root);
  const productButton = root.querySelector('[data-mx-h2i-open-product]');
  if (productButton) {
    productButton.addEventListener('click', () => {
      const productId = productButton.dataset.productId;
      const app = orderedAppCenterApps().find((item) => productNetworkIdForApp(item) === productId && launcherModeForApp(item) === 'standalone');
      if (app) state.activeAppNode = app.appId;
      state.mxH2iSurface = 'product';
      closeMxH2iLeaseDrawer({ restoreFocus: false });
      renderAppCenterShell();
    });
  }
  const refresh = root.querySelector('[data-mx-h2i-refresh-dashboard]');
  if (refresh) refresh.addEventListener('click', () => void refreshProducts());
  const select = root.querySelector('[data-launcher-network-product-filter]');
  if (select) select.addEventListener('change', () => {
    selectLauncherNetworkProduct(select.value);
    renderAppCenterShell();
  });
  for (const button of root.querySelectorAll('[data-launcher-network-product-select]')) {
    button.addEventListener('click', () => {
      selectLauncherNetworkProduct(button.dataset.launcherNetworkProductSelect);
      renderAppCenterShell();
    });
  }
  root.querySelector('[data-mx-h2i-anonymous-quick-request]')?.addEventListener('click', (event) => {
    state.mxH2iAnonymousQuickConfirmation = {
      productId: event.currentTarget.dataset.productId,
      targetPolicy: event.currentTarget.dataset.mxH2iAnonymousQuickRequest
    };
    renderSelectedAppDetail();
  });
  root.querySelector('[data-mx-h2i-anonymous-quick-cancel]')?.addEventListener('click', () => {
    state.mxH2iAnonymousQuickConfirmation = null;
    renderSelectedAppDetail();
  });
  root.querySelector('[data-mx-h2i-anonymous-quick-confirm]')?.addEventListener('click', (event) => {
    void saveMxH2iAnonymousQuickPolicy(
      event.currentTarget.dataset.productId,
      event.currentTarget.dataset.mxH2iAnonymousQuickConfirm
    );
  });
  for (const jump of root.querySelectorAll('[data-mx-h2i-jump]')) {
    jump.addEventListener('click', () => {
      const targetId = jump.dataset.mxH2iJump === 'policy' ? 'mx-h2i-policy' : 'mx-h2i-connections';
      root.querySelector(`#${targetId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  bindMxH2iTopologyControls(root, leases, product);
}

function refreshMxH2iTopologyExplorer(root, leases, product, focus = null) {
  const current = root?.querySelector?.('#mx-h2i-topology');
  if (!current) return;
  const products = product ? [product] : launcherNetworkStandaloneProducts();
  const productId = product?.productId || LAUNCHER_NETWORK_ALL_PRODUCTS;
  disposeMxH2iTopology();
  current.outerHTML = renderMxH2iTopologyExplorer(leases, product, {
    leaseDataAvailable: true,
    products,
    productId
  });
  bindMxH2iTopologyControls(root, leases, product);
  if (!focus?.selector) return;
  requestAnimationFrame(() => {
    const target = root.querySelector(focus.selector);
    target?.focus?.();
    if (target instanceof HTMLInputElement && Number.isInteger(focus.cursor)) {
      target.setSelectionRange(focus.cursor, focus.cursor);
    }
  });
}

function mxH2iTopologyLeaseForNode(leases, nodeId) {
  const viewport = mxH2iTopologyWindow(leases);
  const normalized = String(nodeId || '').trim();
  return viewport.rows.find((lease) => mxH2iTopologyClientNodeId(lease) === normalized) || null;
}

function activateMxH2iTopologyNode(root, leases, product, nodeId, returnFocus = null) {
  const normalized = String(nodeId || '').trim();
  const lease = mxH2iTopologyLeaseForNode(leases, normalized);
  if (lease) {
    openMxH2iLeaseDrawer(mxH2iLeaseDrawerKey(lease), lease.productId, returnFocus);
    return;
  }
  const groupNode = mxH2iTopologyGroupNode(leases, normalized);
  if (groupNode) {
    state.mxH2iTopologyView.identity = groupNode.group;
    state.mxH2iTopologyView.page = 1;
    state.mxH2iTopologyView.selectedNodeId = normalized;
    state.mxH2iTopologyView.selectedLeaseKey = null;
    if (launcherNetworkSelectedProductId() !== groupNode.productId) {
      selectLauncherNetworkProduct(groupNode.productId);
      state.mxH2iTopologyView.identity = groupNode.group;
      renderAppCenterShell();
      return;
    }
    refreshMxH2iTopologyExplorer(root, leases, product, { selector: '[data-mx-h2i-topology-identity]' });
    return;
  }
  if (normalized.startsWith('product:')) {
    const productId = normalized.slice('product:'.length);
    if (!launcherNetworkStandaloneProducts().some((item) => item.productId === productId)) return;
    selectLauncherNetworkProduct(productId);
    renderAppCenterShell();
    return;
  }
  if (normalized === 'domestic') {
    setActiveView('admin', {
      menu: 'operations',
      section: 'deployment',
      subsection: 'domestic',
      deploymentKind: 'domestic'
    });
    return;
  }
  if (normalized === 'internal') {
    if (!product) return;
    const app = orderedAppCenterApps().find((item) => productNetworkIdForApp(item) === product.productId && launcherModeForApp(item) === 'standalone');
    if (app) state.activeAppNode = app.appId;
    state.mxH2iSurface = 'product';
    closeMxH2iLeaseDrawer({ restoreFocus: false });
    renderAppCenterShell();
  }
}

function bindMxH2iTopologySelectionActions(root, leases, product) {
  const section = root?.querySelector?.('#mx-h2i-topology');
  if (!section) return;
  section.querySelector('[data-mx-h2i-topology-open-selected]')?.addEventListener('click', (event) => {
    activateMxH2iTopologyNode(
      root,
      leases,
      product,
      event.currentTarget.dataset.mxH2iTopologyOpenSelected,
      event.currentTarget
    );
  });
  section.querySelector('[data-mx-h2i-topology-observe-selected]')?.addEventListener('click', (event) => {
    const lease = mxH2iTopologyLeaseForNode(
      leases,
      event.currentTarget.dataset.mxH2iTopologyObserveSelected
    );
    if (lease) void loadMxH2iTopologyRuntimeObservation(root, section, leases, product, lease);
  });
  section.querySelector('[data-mx-h2i-topology-refresh-traffic]')?.addEventListener('click', (event) => {
    const lease = mxH2iTopologyLeaseForNode(
      leases,
      event.currentTarget.dataset.mxH2iTopologyRefreshTraffic
    );
    if (lease) void loadMxH2iTopologyTrafficHistory(root, section, leases, product, lease);
  });
  section.querySelector('[data-mx-h2i-topology-apply-group]')?.addEventListener('click', (event) => {
    activateMxH2iTopologyNode(root, leases, product, event.currentTarget.dataset.mxH2iTopologyApplyGroup, event.currentTarget);
  });
  section.querySelector('[data-mx-h2i-topology-select-product]')?.addEventListener('click', (event) => {
    activateMxH2iTopologyNode(root, leases, product, `product:${event.currentTarget.dataset.mxH2iTopologySelectProduct}`, event.currentTarget);
  });
  section.querySelector('[data-mx-h2i-topology-open-domestic]')?.addEventListener('click', (event) => {
    activateMxH2iTopologyNode(root, leases, product, 'domestic', event.currentTarget);
  });
  section.querySelector('[data-mx-h2i-topology-open-product]')?.addEventListener('click', (event) => {
    activateMxH2iTopologyNode(root, leases, product, 'internal', event.currentTarget);
  });
}

function renderMxH2iTopologySelection(root, leases, product, nodeId) {
  const section = root?.querySelector?.('#mx-h2i-topology');
  if (!section) return;
  const normalized = String(nodeId || '').trim();
  const selectedLease = mxH2iTopologyLeaseForNode(leases, normalized);
  const groupNode = mxH2iTopologyGroupNode(leases, normalized);
  const productNode = normalized.startsWith('product:')
    && launcherNetworkStandaloneProducts().some((item) => `product:${item.productId}` === normalized);
  const valid = Boolean(selectedLease)
    || Boolean(groupNode)
    || productNode
    || ['domestic', 'internal'].includes(normalized);
  const nextLeaseKey = selectedLease ? mxH2iLeaseDrawerKey(selectedLease) : null;
  if (state.mxH2iTopologyView.selectedLeaseKey !== nextLeaseKey) {
    resetMxH2iTopologyRuntimeObservation();
    resetMxH2iTopologyTrafficHistory();
  }
  state.mxH2iTopologyView.selectedNodeId = valid ? normalized : null;
  state.mxH2iTopologyView.selectedLeaseKey = nextLeaseKey;
  const selection = section.querySelector('[data-mx-h2i-topology-selection]');
  if (selection) {
    selection.innerHTML = renderMxH2iTopologySelectedNode(
      state.mxH2iTopologyView.selectedNodeId,
      leases,
      product
    );
  }
  for (const button of section.querySelectorAll('[data-mx-h2i-topology-node]')) {
    button.setAttribute('aria-pressed', button.dataset.mxH2iTopologyNode === state.mxH2iTopologyView.selectedNodeId ? 'true' : 'false');
  }
  bindMxH2iTopologySelectionActions(root, leases, product);
  setMxH2iTopologyNodeSelection(state.mxH2iTopology, state.mxH2iTopologyView.selectedNodeId);
  updateMxH2iTopologyTrafficEvidence(state.mxH2iTopology, selectedLease);
  if (selectedLease) {
    void loadMxH2iTopologyActivity(section, selectedLease);
    void loadMxH2iTopologyTrafficHistory(root, section, leases, product, selectedLease);
  }
}

async function loadMxH2iTopologyTrafficHistory(root, section, leases, product, lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const productId = mxH2iTopologyProductId(lease);
  const leaseKey = mxH2iLeaseDrawerKey(lease);
  if (!leaseId || !productId || !section?.isConnected) return;
  if (state.mxH2iTopologyTrafficHistory.loading
    && state.mxH2iTopologyTrafficHistory.leaseId === leaseId
    && state.mxH2iTopologyTrafficHistory.productId === productId) return;
  const requestScope = captureLauncherNetworkRequestScope();
  const requestSequence = Number(state.mxH2iTopologyTrafficHistory.requestSequence || 0) + 1;
  state.mxH2iTopologyTrafficHistory = {
    leaseId,
    productId,
    loading: true,
    error: null,
    history: null,
    requestSequence
  };
  const requestIsCurrent = () => (
    section.isConnected
    && isLauncherNetworkRequestScopeCurrent(requestScope)
    && state.mxH2iTopologyTrafficHistory.requestSequence === requestSequence
    && state.mxH2iTopologyTrafficHistory.leaseId === leaseId
    && state.mxH2iTopologyTrafficHistory.productId === productId
    && state.mxH2iTopologyView.selectedLeaseKey === leaseKey
  );
  const renderTraffic = () => {
    if (!requestIsCurrent()) return;
    const selection = section.querySelector('[data-mx-h2i-topology-selection]');
    if (selection) {
      selection.innerHTML = renderMxH2iTopologySelectedNode(
        state.mxH2iTopologyView.selectedNodeId,
        leases,
        product
      );
      bindMxH2iTopologySelectionActions(root, leases, product);
    }
    updateMxH2iTopologyTrafficEvidence(state.mxH2iTopology, lease);
  };
  renderTraffic();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/leases/${encodeURIComponent(leaseId)}/traffic-history?limit=12`);
    if (!requestIsCurrent()) return;
    state.mxH2iTopologyTrafficHistory = {
      leaseId,
      productId,
      loading: false,
      error: null,
      history: mxH2iTrafficHistoryFromPayload(payload, lease),
      requestSequence
    };
    renderTraffic();
  } catch (error) {
    if (!requestIsCurrent()) return;
    state.mxH2iTopologyTrafficHistory = {
      leaseId,
      productId,
      loading: false,
      error: error.message,
      history: null,
      requestSequence
    };
    renderTraffic();
  }
}

async function loadMxH2iTopologyRuntimeObservation(root, section, leases, product, lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  const productId = mxH2iTopologyProductId(lease);
  const leaseKey = mxH2iLeaseDrawerKey(lease);
  if (!leaseId || !productId || !section?.isConnected) return;
  const requestScope = captureLauncherNetworkRequestScope();
  const previousSamples = state.mxH2iTopologyRuntimeObservation.leaseId === leaseId
    && state.mxH2iTopologyRuntimeObservation.productId === productId
    ? asArray(state.mxH2iTopologyRuntimeObservation.samples)
    : [];
  const requestSequence = Number(state.mxH2iTopologyRuntimeObservation.requestSequence || 0) + 1;
  state.mxH2iTopologyRuntimeObservation = {
    leaseId,
    productId,
    loading: true,
    error: null,
    samples: previousSamples,
    requestSequence
  };
  const requestIsCurrent = () => (
    section.isConnected
    && isLauncherNetworkRequestScopeCurrent(requestScope)
    && state.mxH2iTopologyRuntimeObservation.requestSequence === requestSequence
    && state.mxH2iTopologyRuntimeObservation.leaseId === leaseId
    && state.mxH2iTopologyRuntimeObservation.productId === productId
    && state.mxH2iTopologyView.selectedLeaseKey === leaseKey
  );
  const renderSelection = () => {
    if (!requestIsCurrent()) return;
    const selection = section.querySelector('[data-mx-h2i-topology-selection]');
    if (!selection) return;
    selection.innerHTML = renderMxH2iTopologySelectedNode(
      state.mxH2iTopologyView.selectedNodeId,
      leases,
      product
    );
    bindMxH2iTopologySelectionActions(root, leases, product);
  };
  renderSelection();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/leases/${encodeURIComponent(leaseId)}/runtime-observation`, {
      method: 'POST',
      body: {
        requestedBy: 'launcher-network-node-inspector'
      }
    });
    if (!requestIsCurrent()) return;
    const observation = mxH2iRuntimeObservationFromPayload(payload, lease);
    state.mxH2iTopologyRuntimeObservation = {
      leaseId,
      productId,
      loading: false,
      error: null,
      samples: [...previousSamples, observation].slice(-2),
      requestSequence
    };
    renderSelection();
  } catch (error) {
    if (!requestIsCurrent()) return;
    state.mxH2iTopologyRuntimeObservation = {
      leaseId,
      productId,
      loading: false,
      error: error.message,
      samples: previousSamples,
      requestSequence
    };
    renderSelection();
  }
}

async function loadMxH2iTopologyActivity(section, lease) {
  const leaseId = String(lease?.leaseId || '').trim();
  if (!leaseId || !section?.isConnected) return;
  const requestSequence = Number(state.mxH2iTopologyActivity.requestSequence || 0) + 1;
  state.mxH2iTopologyActivity = {
    leaseId,
    loading: true,
    error: null,
    activity: [],
    requestSequence
  };
  const renderActivity = () => {
    if (!section.isConnected
      || state.mxH2iTopologyActivity.requestSequence !== requestSequence
      || state.mxH2iTopologyView.selectedLeaseKey !== mxH2iLeaseDrawerKey(lease)) return;
    const activityRoot = section.querySelector('[data-mx-h2i-topology-activity]');
    if (activityRoot) activityRoot.outerHTML = renderMxH2iTopologyActivity(lease);
  };
  renderActivity();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/leases/${encodeURIComponent(leaseId)}/activity`);
    if (state.mxH2iTopologyActivity.requestSequence !== requestSequence
      || state.mxH2iTopologyView.selectedLeaseKey !== mxH2iLeaseDrawerKey(lease)
      || !section.isConnected) return;
    state.mxH2iTopologyActivity = {
      leaseId,
      loading: false,
      error: null,
      activity: mxH2iTopologyActivityItems(payload, leaseId),
      requestSequence
    };
    renderActivity();
  } catch (error) {
    if (state.mxH2iTopologyActivity.requestSequence !== requestSequence
      || state.mxH2iTopologyView.selectedLeaseKey !== mxH2iLeaseDrawerKey(lease)
      || !section.isConnected) return;
    state.mxH2iTopologyActivity = {
      leaseId,
      loading: false,
      error: error.message,
      activity: [],
      requestSequence
    };
    renderActivity();
  }
}

function mxH2iTopologyPageFocusSelector(direction, viewport) {
  const normalized = direction === 'next' ? 'next' : 'previous';
  const reachedBoundary = normalized === 'next'
    ? viewport.page >= viewport.totalPages
    : viewport.page <= 1;
  return reachedBoundary
    ? '[data-mx-h2i-topology-page-label]'
    : `[data-mx-h2i-topology-page="${normalized}"]`;
}

function bindMxH2iTopologyControls(root, leases, product) {
  const section = root?.querySelector?.('#mx-h2i-topology');
  if (!section) return;
  const productScope = product?.productId || LAUNCHER_NETWORK_ALL_PRODUCTS;
  const query = section.querySelector('[data-mx-h2i-topology-query]');
  if (query) {
    query.addEventListener('input', () => {
      state.mxH2iTopologyView.query = query.value || '';
      state.mxH2iTopologyView.page = 1;
      if (state.mxH2iTopologyQueryTimer !== null) clearTimeout(state.mxH2iTopologyQueryTimer);
      const cursor = query.selectionStart;
      const queryTimer = setTimeout(() => {
        if (state.mxH2iTopologyQueryTimer === queryTimer) state.mxH2iTopologyQueryTimer = null;
        if (!section.isConnected
          || root?.querySelector?.('#mx-h2i-topology') !== section
          || launcherNetworkSelectedProductId() !== productScope) return;
        refreshMxH2iTopologyExplorer(root, leases, product, {
          selector: '[data-mx-h2i-topology-query]',
          cursor
        });
      }, 160);
      state.mxH2iTopologyQueryTimer = queryTimer;
    });
  }
  section.querySelector('[data-mx-h2i-topology-identity]')?.addEventListener('change', (event) => {
    state.mxH2iTopologyView.identity = ['employee', 'feishu', 'anonymous'].includes(event.currentTarget.value)
      ? event.currentTarget.value
      : 'all';
    state.mxH2iTopologyView.page = 1;
    refreshMxH2iTopologyExplorer(root, leases, product, { selector: '[data-mx-h2i-topology-identity]' });
  });
  for (const groupButton of section.querySelectorAll('[data-mx-h2i-topology-filter-group]')) {
    groupButton.addEventListener('click', () => {
      state.mxH2iTopologyView.identity = ['employee', 'feishu', 'anonymous'].includes(groupButton.dataset.mxH2iTopologyFilterGroup)
        ? groupButton.dataset.mxH2iTopologyFilterGroup
        : 'all';
      state.mxH2iTopologyView.page = 1;
      refreshMxH2iTopologyExplorer(root, leases, product, { selector: '[data-mx-h2i-topology-identity]' });
    });
  }
  for (const pageButton of section.querySelectorAll('[data-mx-h2i-topology-page]')) {
    pageButton.addEventListener('click', () => {
      const direction = pageButton.dataset.mxH2iTopologyPage === 'next' ? 'next' : 'previous';
      state.mxH2iTopologyView.page += direction === 'next' ? 1 : -1;
      const viewport = mxH2iTopologyWindow(leases);
      state.mxH2iTopologyView.page = viewport.page;
      refreshMxH2iTopologyExplorer(root, leases, product, {
        selector: mxH2iTopologyPageFocusSelector(direction, viewport)
      });
    });
  }
  for (const nodeButton of section.querySelectorAll('[data-mx-h2i-topology-node]')) {
    nodeButton.addEventListener('click', () => {
      renderMxH2iTopologySelection(root, leases, product, nodeButton.dataset.mxH2iTopologyNode);
    });
  }
  bindMxH2iTopologySelectionActions(root, leases, product);
  section.querySelector('[data-mx-h2i-topology-camera="reset"]')?.addEventListener('click', () => {
    resetMxH2iTopologyCamera();
  });
  section.querySelector('[data-mx-h2i-topology-camera="fit"]')?.addEventListener('click', () => {
    fitMxH2iTopologyCamera();
  });
  section.querySelector('[data-mx-h2i-topology-labels]')?.addEventListener('click', (event) => {
    state.mxH2iTopologyView.labelsVisible = !state.mxH2iTopologyView.labelsVisible;
    event.currentTarget.setAttribute('aria-pressed', state.mxH2iTopologyView.labelsVisible ? 'true' : 'false');
    event.currentTarget.textContent = state.mxH2iTopologyView.labelsVisible ? 'Hide labels' : 'Show labels';
    setMxH2iTopologyLabels(state.mxH2iTopology, state.mxH2iTopologyView.labelsVisible);
  });
  const canvas = section.querySelector('[data-mx-h2i-topology-canvas]');
  requestAnimationFrame(() => {
    if (canvas?.isConnected
      && canvas === section.querySelector('[data-mx-h2i-topology-canvas]')
      && state.activeView === 'app-center'
      && state.activeAppNode === MX_H2I_PRODUCT_ID
      && state.mxH2iSurface === 'dashboard') {
      initMxH2iTopology(section, leases, {
        product,
        products: product ? [product] : launcherNetworkStandaloneProducts(),
        onSelect: (nodeId) => renderMxH2iTopologySelection(root, leases, product, nodeId),
        onActivate: (nodeId, returnFocus) => activateMxH2iTopologyNode(root, leases, product, nodeId, returnFocus)
      });
    }
  });
  const selectedLease = mxH2iTopologyLeaseForNode(leases, state.mxH2iTopologyView.selectedNodeId);
  if (selectedLease) {
    void loadMxH2iTopologyActivity(section, selectedLease);
    void loadMxH2iTopologyTrafficHistory(root, section, leases, product, selectedLease);
  }
}

async function saveMxH2iAnonymousQuickPolicy(productId, targetPolicy) {
  if (state.anonymousPolicyBusyProductId) return;
  const normalizedProductId = String(productId || '').trim().toLowerCase();
  const confirmation = state.mxH2iAnonymousQuickConfirmation;
  if (normalizedProductId === LAUNCHER_NETWORK_ALL_PRODUCTS
    || launcherNetworkSelectedProductId() !== normalizedProductId
    || confirmation?.productId !== normalizedProductId
    || confirmation?.targetPolicy !== targetPolicy) {
    state.mxH2iAnonymousQuickConfirmation = null;
    return;
  }
  const anonymousEnrollmentPolicy = targetPolicy === 'enabled' ? 'enabled' : 'disabled';
  const current = launcherProductById(normalizedProductId);
  const displayName = launcherProductDisplayName(normalizedProductId, current);
  if (!current || state.launcherProductsError) {
    state.mxH2iAnonymousQuickConfirmation = null;
    state.anonymousPolicyFeedback = {
      productId: normalizedProductId,
      kind: 'error',
      message: `${displayName} ProductNetwork policy is unavailable. Refresh data before changing anonymous admission.`
    };
    renderSelectedAppDetail();
    return;
  }
  const anonymousUiVisibility = anonymousUiVisibilityForProduct(current);
  const requestScope = captureLauncherNetworkRequestScope();
  state.anonymousPolicyBusyProductId = normalizedProductId;
  state.anonymousPolicyFeedback = {
    productId: normalizedProductId,
    kind: 'info',
    message: `Saving ${displayName} anonymous admission as ${anonymousEnrollmentPolicy}; other ProductNetworks are unchanged.`
  };
  renderSelectedAppDetail();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(normalizedProductId)}`, {
      method: 'POST',
      body: {
        anonymousEnrollmentPolicy,
        anonymousUiVisibility,
        requestedBy: 'desktop-admin',
        requestId: `desktop-launcher-network-anonymous-quick-${Date.now()}`
      }
    });
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return;
    upsertLocalLauncherProduct({
      ...current,
      ...(payload?.product || {}),
      productId: normalizedProductId,
      anonymousEnrollmentPolicy: payload?.product?.anonymousEnrollmentPolicy || anonymousEnrollmentPolicy,
      anonymousUiVisibility: payload?.product?.anonymousUiVisibility || anonymousUiVisibility
    });
    state.anonymousPolicyFeedback = {
      productId: normalizedProductId,
      kind: 'success',
      message: `${displayName} anonymous admission is ${anonymousEnrollmentPolicy}. Other products, employee login, existing leases, and WireGuard peers were not changed.`
    };
    if (launcherNetworkSelectedProductId() === normalizedProductId) state.mxH2iAnonymousQuickConfirmation = null;
  } catch (error) {
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return;
    state.anonymousPolicyFeedback = { productId: normalizedProductId, kind: 'error', message: error.message };
  } finally {
    if (isLauncherNetworkRequestScopeCurrent(requestScope)) {
      if (state.anonymousPolicyBusyProductId === normalizedProductId) state.anonymousPolicyBusyProductId = null;
      if (launcherNetworkSelectedProductId() === normalizedProductId) renderSelectedAppDetail();
    }
  }
}

function renderSelectedAppDetail() {
  disposeMxH2iTopology();
  if (!appSelectedDetail) return;
  const app = activeAppCenterApp();
  const mode = launcherModeForApp(app);
  const productId = productNetworkIdForApp(app);
  const product = launcherProductNetwork(productId);
  const channelProductId = standaloneChannelIdForApp(app);
  const channelProduct = launcherProductNetwork(channelProductId);
  const leases = launcherLeasesForProduct(channelProductId).filter((lease) => (
    app.appId === MX_H2I_PRODUCT_ID
      ? launcherLeaseIsActiveClientRecord(lease)
      : launcherLeaseIsRuntimeClient(lease)
  ));
  const mxH2iSmokeLeases = launcherLeasesForProduct(MX_H2I_PRODUCT_ID);
  const latestLease = leases[0] || null;
  const error = state.launcherLeasesError || '';
  const channels = asArray(app.channels).length ? asArray(app.channels) : ['shadow', 'beta', 'stable'];
  const capabilities = Array.from(new Set([
    ...asArray(app.requiredCapabilities),
    mode === 'standalone' ? 'launcher-standalone' : 'launcher-embed-sdk',
    'rbac-scope',
    'gray-release'
  ])).slice(0, 8);
  const channelLabel = mode === 'standalone'
    ? 'self'
    : launcherProductDisplayName(channelProductId, channelProduct);
  const isBrokerSession = mode !== 'standalone';
  const networkBadge = isBrokerSession
    ? 'broker-session'
    : latestLease?.leaseIp || product?.serviceVip || channelProduct?.serviceVip || '10.88.100.1';
  const serviceContext = isBrokerSession
    ? product?.serviceVip || channelProduct?.serviceVip || 'channel context'
    : product?.serviceVip || '-';
  const appName = app.displayName || launcherProductDisplayName(app.appId, null);
  const insightHubAdminEntrypoint = app.appId === MX_INSIGHT_HUB_APP_ID
    ? safeHttpEntrypoint(app.entrypoints?.admin)
    : null;
  if (app.appId === MX_H2I_PRODUCT_ID && state.mxH2iSurface === 'dashboard') {
    const selectedProduct = launcherNetworkSelectedProduct();
    const dashboardLeases = launcherNetworkActiveLeases();
    appSelectedDetail.innerHTML = renderMxH2iDashboard(selectedProduct, dashboardLeases);
    bindMxH2iDashboardControls(appSelectedDetail, dashboardLeases, selectedProduct);
    renderMxH2iLeaseDrawer();
    return;
  }
  appSelectedDetail.innerHTML = `
    <section class="app-workbench" aria-labelledby="selected-app-title">
      <header class="app-workbench-hero">
        <div>
          <span class="site-kind">Launcher App</span>
          <h3 id="selected-app-title">${escapeHtml(appName)}</h3>
          <p>${escapeHtml(app.description || 'Launcher powered application.')}</p>
        </div>
        <span class="product-state">${escapeHtml(appStatusLabel(app))}</span>
        <div class="action-row">
          <button class="primary-button" type="button" data-selected-app-launch>Launch</button>
          <button class="secondary-button" type="button" data-selected-app-edit>Edit App</button>
          <button class="secondary-button" type="button" data-selected-app-users>Users / RBAC</button>
          <button class="secondary-button" type="button" data-selected-app-admin ${app.appId === MX_INSIGHT_HUB_APP_ID && !insightHubAdminEntrypoint ? 'disabled title="Configure entrypoints.admin with an http(s) URL"' : ''}>Open Admin</button>
        </div>
      </header>

      ${renderAppCenterRegistryRefreshError()}
      ${error ? `<div class="feedback error">${escapeHtml(error)}</div>` : ''}

      ${renderInsightHubOverviewCard(app)}

      <section class="product-network-panel app-workbench-network" aria-label="Selected application network">
        <div class="product-network-head">
          <div>
            <strong>Launcher Channel</strong>
            <span>${escapeHtml(mode === 'standalone' ? 'standalone owner' : `embed via ${channelLabel}`)}</span>
          </div>
          <span class="product-network-badge">${escapeHtml(networkBadge)}</span>
        </div>
        <div class="product-network-facts">
          <span><strong>${escapeHtml(mode)}</strong><small>launcher mode</small></span>
          <span><strong>${escapeHtml(channelLabel)}</strong><small>standalone channel</small></span>
          <span><strong>${escapeHtml(isBrokerSession ? 'broker-session' : 'owner')}</strong><small>network scope</small></span>
          <span><strong>${escapeHtml(serviceContext)}</strong><small>${escapeHtml(isBrokerSession ? 'service context' : 'service VIP')}</small></span>
          <span><strong>${escapeHtml(product?.internalControlIp || channelProduct?.internalControlIp || '10.88.88.88')}</strong><small>Internal</small></span>
          <span><strong>${escapeHtml(formatLeaseRange(channelProduct?.userLeaseStart, channelProduct?.userLeaseEnd))}</strong><small>password employees</small></span>
          <span><strong>${escapeHtml(formatLeaseRange(channelProduct?.feishuLeaseStart, channelProduct?.feishuLeaseEnd))}</strong><small>Feishu employees</small></span>
        </div>
      </section>

      ${mode === 'standalone' && app.appId !== MX_H2I_PRODUCT_ID
        ? renderStandaloneAnonymousPolicy(product)
        : ''}

      ${renderSelectedAppServiceVipSmoke(app)}

      <div class="app-workbench-panels">
        <section class="app-workbench-panel">
          <div class="app-workbench-panel-head">
            <span>01</span>
            <strong>Config Management</strong>
          </div>
          <div class="app-workbench-facts">
            <span><strong>${escapeHtml(app.appId || '-')}</strong><small>app id</small></span>
            <span><strong>${escapeHtml(app.category || 'custom')}</strong><small>category</small></span>
            <span><strong>${escapeHtml(app.version || '0.1.0')}</strong><small>version</small></span>
            <span><strong>${escapeHtml(app.enabled === false ? 'disabled' : 'enabled')}</strong><small>client visibility</small></span>
          </div>
        </section>

        <section class="app-workbench-panel">
          <div class="app-workbench-panel-head">
            <span>02</span>
            <strong>Gray Release</strong>
          </div>
          <div class="app-release-lanes">
            ${channels.map((channel, index) => `
              <article>
                <strong>${escapeHtml(channel)}</strong>
                <span>${escapeHtml(index === 0 ? 'canary' : index === channels.length - 1 ? 'stable' : 'progressive')}</span>
                <small>${escapeHtml(app.version || '0.1.0')}</small>
              </article>
            `).join('')}
          </div>
        </section>

        <section class="app-workbench-panel">
          <div class="app-workbench-panel-head">
            <span>03</span>
            <strong>Features</strong>
          </div>
          <div class="app-feature-chips">
            ${capabilities.map((capability) => `<span>${escapeHtml(capability)}</span>`).join('')}
          </div>
        </section>

        <section class="app-workbench-panel">
          <div class="app-workbench-panel-head">
            <span>04</span>
            <strong>Permissions</strong>
          </div>
          <div class="app-permission-rows">
            <article><strong>${escapeHtml(app.appId || 'app')}:use</strong><span>runtime access</span><small>0 users</small></article>
            <article><strong>${escapeHtml(app.appId || 'app')}:admin</strong><span>admin access</span><small>0 users</small></article>
            <article><strong>${escapeHtml(app.appId || 'app')}:release</strong><span>release access</span><small>0 users</small></article>
          </div>
        </section>
      </div>

      <section class="app-workbench-panel app-service-registry">
        <div class="app-workbench-panel-head">
          <span>05</span>
          <strong>Service Registry</strong>
        </div>
        <div class="app-workbench-facts">
          <span><strong>${escapeHtml(`${app.appId || 'app'}.launcher`)}</strong><small>sdk namespace</small></span>
          <span><strong>${escapeHtml(channelProduct.defaultDomesticSiteId || 'domestic-main')}</strong><small>domestic relay</small></span>
          <span><strong>${escapeHtml(product.updatePolicy || 'launcher-managed')}</strong><small>update policy</small></span>
          <span><strong>${escapeHtml(String(leases.length))}</strong><small>${app.appId === MX_H2I_PRODUCT_ID ? 'active lease records' : 'runtime leases'}</small></span>
        </div>
      </section>

      ${app.appId === MX_H2I_PRODUCT_ID ? '' : `
        <section class="product-network-panel app-workbench-leases" aria-label="Launcher leases">
          <div class="product-network-head">
            <div>
              <strong>Runtime Leases</strong>
              <span>${escapeHtml(channelLabel)} channel clients</span>
            </div>
          </div>
          <div class="product-lease-list">
            ${leases.slice(0, 4).map((lease) => `
              <article>
                <strong>${escapeHtml(lease.leaseIp || '-')}</strong>
                <span>${escapeHtml(`${lease.identityKind || 'identity'} / ${lease.leaseProfile || 'legacy-profile'} / ${lease.launcherMode || 'mode'} / ${lease.deviceLabel || lease.deviceId || '-'}`)}</span>
                <small title="${escapeHtml(launcherLeaseRuntimeMetadataLabel(lease))}">${escapeHtml(launcherLeaseRuntimeMetadataLabel(lease))}</small>
              </article>
            `).join('') || '<div class="empty-state">No Launcher client lease yet.</div>'}
          </div>
          <div class="product-network-actions">
            <button class="secondary-button" type="button" data-selected-app-domestic>Domestic Setup</button>
          </div>
        </section>
      `}

      ${app.appId === MX_H2I_PRODUCT_ID ? `
        <details class="product-network-advanced" ${mxH2iSmokeLeases.length ? '' : 'open'}>
          <summary>Advanced lease smoke</summary>
          ${renderRelayEnrollmentPanel({
            productId: MX_H2I_PRODUCT_ID,
            lockProduct: true,
            title: 'MX-H2I Relay Smoke',
            actionLabel: 'Create MX-H2I Lease',
            compact: true
          })}
        </details>
      ` : ''}
    </section>
  `;
  bindRelayEnrollmentControls(appSelectedDetail);
  bindAppCenterRegistryRefreshControls(appSelectedDetail);
  const launchButton = appSelectedDetail.querySelector('[data-selected-app-launch]');
  if (launchButton) launchButton.addEventListener('click', () => void launchHdiProduct());
  const editButton = appSelectedDetail.querySelector('[data-selected-app-edit]');
  if (editButton) editButton.addEventListener('click', () => openAppCatalogEditor('edit', app.appId));
  const usersButton = appSelectedDetail.querySelector('[data-selected-app-users]');
  if (usersButton) {
    usersButton.addEventListener('click', () => {
      setActiveView('admin', {
        menu: 'internal',
        section: 'foundations',
        subsection: 'user-center'
      });
    });
  }
  const adminButton = appSelectedDetail.querySelector('[data-selected-app-admin]');
  if (adminButton) {
    adminButton.addEventListener('click', () => {
      if (app.appId === MX_INSIGHT_HUB_APP_ID) {
        openHttpEntrypoint(app.entrypoints?.admin);
        return;
      }
      void api.openAdmin(serverInput.value);
    });
  }
  const insightHubRefresh = appSelectedDetail.querySelector('[data-insight-hub-refresh]');
  if (insightHubRefresh) insightHubRefresh.addEventListener('click', () => void loadInsightHubOverview());
  const domesticButton = appSelectedDetail.querySelector('[data-selected-app-domestic]');
  if (domesticButton) {
    domesticButton.addEventListener('click', () => {
      setActiveView('admin', {
        menu: 'operations',
        section: 'deployment',
        subsection: 'domestic',
        deploymentKind: 'domestic'
      });
    });
  }
  const cidrSyncButton = appSelectedDetail.querySelector('[data-service-vip-sync-domestic-cidrs]');
  if (cidrSyncButton) {
    cidrSyncButton.addEventListener('click', () => {
      void syncLauncherServiceVipDomesticCidrs(
        cidrSyncButton.dataset.serviceVipSyncDomesticCidrs,
        cidrSyncButton.dataset.serviceVipSyncApp
      );
    });
  }
  const reconcileButton = appSelectedDetail.querySelector('[data-service-vip-reconcile]');
  if (reconcileButton) {
    reconcileButton.addEventListener('click', () => {
      void reconcileLauncherServiceVip(
        reconcileButton.dataset.serviceVipReconcileSite,
        reconcileButton.dataset.serviceVipReconcileApp
      );
    });
  }
  const domesticSetupButton = appSelectedDetail.querySelector('[data-service-vip-open-domestic-setup]');
  if (domesticSetupButton) {
    domesticSetupButton.addEventListener('click', () => {
      openDomesticSetupFromServiceVip(app);
    });
  }
  if (mode === 'standalone') bindStandaloneAnonymousPolicyControls(appSelectedDetail);
}

function applyMxH2iLeaseFilters(root, leases) {
  const page = mxH2iLeasePage(leases, state.mxH2iLeaseFilter);
  state.mxH2iLeaseFilter.page = page.page;
  const body = root.querySelector('[data-mx-h2i-lease-body]');
  if (body) body.innerHTML = page.rows.map((lease) => renderMxH2iLeaseTableRow(lease)).join('');
  const count = root.querySelector('[data-mx-h2i-filter-count]');
  if (count) count.textContent = mxH2iLeasePageSummary(page);
  const empty = root.querySelector('[data-mx-h2i-filter-empty]');
  if (empty) empty.hidden = page.filteredCount > 0;
  const label = root.querySelector('[data-mx-h2i-page-label]');
  if (label) label.textContent = `Page ${page.page} of ${page.totalPages}`;
  const previous = root.querySelector('[data-mx-h2i-lease-page="previous"]');
  if (previous) previous.disabled = page.page <= 1;
  const next = root.querySelector('[data-mx-h2i-lease-page="next"]');
  if (next) next.disabled = page.page >= page.totalPages;
}

function bindMxH2iOperationsControls(root, leases) {
  const query = root.querySelector('[data-mx-h2i-lease-query]');
  if (query) {
    query.addEventListener('input', () => {
      state.mxH2iLeaseFilter.query = query.value || '';
      state.mxH2iLeaseFilter.page = 1;
      applyMxH2iLeaseFilters(root, leases);
    });
  }
  const identity = root.querySelector('[data-mx-h2i-lease-identity]');
  if (identity) {
    identity.addEventListener('change', () => {
      state.mxH2iLeaseFilter.identity = ['employee', 'feishu', 'anonymous'].includes(identity.value) ? identity.value : 'all';
      state.mxH2iLeaseFilter.page = 1;
      applyMxH2iLeaseFilters(root, leases);
    });
  }
  const requesterApp = root.querySelector('[data-mx-h2i-lease-app]');
  if (requesterApp) {
    requesterApp.addEventListener('change', () => {
      state.mxH2iLeaseFilter.app = requesterApp.value || 'all';
      state.mxH2iLeaseFilter.page = 1;
      applyMxH2iLeaseFilters(root, leases);
    });
  }
  for (const button of root.querySelectorAll('[data-mx-h2i-lease-page]')) {
    button.addEventListener('click', () => {
      state.mxH2iLeaseFilter.page += button.dataset.mxH2iLeasePage === 'next' ? 1 : -1;
      applyMxH2iLeaseFilters(root, leases);
    });
  }
  const openLease = (event) => {
    const blockedUser = event.target?.closest?.('[data-mx-h2i-blocked-user-open]');
    if (blockedUser && root.contains(blockedUser)) {
      openMxH2iBlockedUserDrawer(blockedUser.dataset.mxH2iBlockedUserOpen, blockedUser.dataset.productId, blockedUser);
      return;
    }
    const row = event.target?.closest?.('[data-mx-h2i-lease-open]');
    if (!row || !root.contains(row)) return;
    openMxH2iLeaseDrawer(row.dataset.mxH2iLeaseOpen, row.dataset.productId, row);
  };
  root.addEventListener('click', openLease);
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const row = event.target?.closest?.('[data-mx-h2i-lease-open]');
    if (!row || !root.contains(row)) return;
    event.preventDefault();
    openLease(event);
  });
  state.mxH2iLeaseFilter.page = mxH2iLeasePage(leases, state.mxH2iLeaseFilter).page;
}

let mxH2iLeaseDrawerReturnFocus = null;

function mxH2iLeaseDrawerKey(lease) {
  return String(lease?.leaseId || lease?.leaseIp || lease?.installId || '').trim();
}

function mxH2iLeaseForDrawer(key = state.mxH2iLeaseDrawer?.leaseKey) {
  const normalized = String(key || '').trim();
  const productId = String(state.mxH2iLeaseDrawer?.productId || '').trim().toLowerCase();
  if (!productId || productId === LAUNCHER_NETWORK_ALL_PRODUCTS) return null;
  const recordedLease = launcherLeasesForProduct(productId)
    .find((lease) => mxH2iLeaseDrawerKey(lease) === normalized) || null;
  if (recordedLease) return recordedLease;
  const access = state.mxH2iLeaseDrawer?.productUserAccess;
  if (!access?.userId) return null;
  return {
    ...(access.lastLease || {}),
    leaseId: access.lastLease?.leaseId || '',
    productId,
    userId: access.userId,
    subject: access.displayName || access.account || access.userId,
    identityKind: 'user',
    status: access.lastLease?.status || 'no lease allocated'
  };
}

function mxH2iBlockedUserAccessById(userId, productId) {
  return mxH2iBlockedUserAccessRows(productId).find((access) => access.userId === userId) || null;
}

function openMxH2iLeaseDrawer(leaseKey, productId, returnFocus = null) {
  const normalizedProductId = String(productId || '').trim().toLowerCase();
  const lease = launcherLeasesForProduct(normalizedProductId)
    .find((item) => mxH2iLeaseDrawerKey(item) === String(leaseKey || '').trim()) || null;
  if (!lease || !mxH2iLeaseDrawer || !mxH2iLeaseBackdrop) return;
  mxH2iLeaseDrawerReturnFocus = returnFocus instanceof HTMLElement ? returnFocus : document.activeElement;
  state.mxH2iLeaseDrawer = {
    leaseKey: mxH2iLeaseDrawerKey(lease),
    productId: normalizedProductId,
    userId: String(lease.userId || '').trim() || null,
    productUserAccess: null,
    accessLoading: false,
    accessError: null,
    actionBusy: false,
    confirmation: null,
    reason: '',
    feedback: null
  };
  renderMxH2iLeaseDrawer();
  if (launcherNetworkSelectedProductId() === normalizedProductId
    && state.mxH2iLeaseDrawer.userId
    && mxH2iLeaseIdentityGroup(lease) === 'employee') {
    void loadMxH2iProductUserAccess(state.mxH2iLeaseDrawer.userId, normalizedProductId);
  }
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-lease-drawer-close]')?.focus();
}

function openMxH2iBlockedUserDrawer(userId, productId, returnFocus = null) {
  const normalizedProductId = String(productId || '').trim().toLowerCase();
  if (launcherNetworkSelectedProductId() !== normalizedProductId) return;
  const access = mxH2iBlockedUserAccessById(String(userId || '').trim(), normalizedProductId);
  if (!access || !mxH2iLeaseDrawer || !mxH2iLeaseBackdrop) return;
  mxH2iLeaseDrawerReturnFocus = returnFocus instanceof HTMLElement ? returnFocus : document.activeElement;
  state.mxH2iLeaseDrawer = {
    leaseKey: mxH2iLeaseDrawerKey(access.lastLease) || `blocked-user:${access.userId}`,
    productId: normalizedProductId,
    userId: access.userId,
    productUserAccess: access,
    accessLoading: false,
    accessError: null,
    actionBusy: false,
    confirmation: null,
    reason: '',
    feedback: null
  };
  renderMxH2iLeaseDrawer();
  void loadMxH2iProductUserAccess(access.userId, normalizedProductId);
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-lease-drawer-close]')?.focus();
}

function closeMxH2iLeaseDrawer(options = {}) {
  if (!mxH2iLeaseDrawer || !mxH2iLeaseBackdrop) return;
  const restoreFocus = options.restoreFocus !== false;
  const closingDrawer = state.mxH2iLeaseDrawer;
  state.mxH2iLeaseDrawer = null;
  mxH2iLeaseDrawer.hidden = true;
  mxH2iLeaseBackdrop.hidden = true;
  mxH2iLeaseDrawer.innerHTML = '';
  if (restoreFocus) {
    const blockedUserButton = Array.from(document.querySelectorAll('[data-mx-h2i-blocked-user-open]'))
      .find((button) => button.dataset.mxH2iBlockedUserOpen === closingDrawer?.userId);
    const leaseRow = Array.from(document.querySelectorAll('[data-mx-h2i-lease-open]'))
      .find((row) => row.dataset.mxH2iLeaseOpen === closingDrawer?.leaseKey);
    const fallback = blockedUserButton
      || leaseRow
      || document.querySelector('[data-mx-h2i-jump="connections"]')
      || document.getElementById('app-refresh');
    if (mxH2iLeaseDrawerReturnFocus?.isConnected) mxH2iLeaseDrawerReturnFocus.focus();
    else fallback?.focus();
  }
  mxH2iLeaseDrawerReturnFocus = null;
}

function trapMxH2iLeaseDrawerFocus(event) {
  if (!mxH2iLeaseDrawer || mxH2iLeaseDrawer.hidden) return;
  const focusable = Array.from(mxH2iLeaseDrawer.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((element) => !element.hidden && element.getAttribute('aria-hidden') !== 'true');
  if (!focusable.length) {
    event.preventDefault();
    mxH2iLeaseDrawer.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !mxH2iLeaseDrawer.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !mxH2iLeaseDrawer.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

function mxH2iProductUserAccessFromPayload(payload) {
  return payload?.productUserAccess || payload?.access || null;
}

async function loadMxH2iProductUserAccess(userId, productId) {
  const drawer = state.mxH2iLeaseDrawer;
  if (!drawer
    || drawer.accessLoading
    || drawer.userId !== userId
    || drawer.productId !== productId
    || launcherNetworkSelectedProductId() !== productId) return;
  const requestScope = captureLauncherNetworkRequestScope();
  drawer.accessLoading = true;
  drawer.accessError = null;
  renderMxH2iLeaseDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(productId)}/users/${encodeURIComponent(userId)}/access`);
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)
      || !state.mxH2iLeaseDrawer
      || state.mxH2iLeaseDrawer.userId !== userId
      || state.mxH2iLeaseDrawer.productId !== productId
      || launcherNetworkSelectedProductId() !== productId) return;
    state.mxH2iLeaseDrawer.productUserAccess = {
      ...(state.mxH2iLeaseDrawer.productUserAccess || {}),
      ...(mxH2iProductUserAccessFromPayload(payload) || {})
    };
  } catch (error) {
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)
      || !state.mxH2iLeaseDrawer
      || state.mxH2iLeaseDrawer.userId !== userId
      || state.mxH2iLeaseDrawer.productId !== productId) return;
    state.mxH2iLeaseDrawer.accessError = error.message;
  } finally {
    if (isLauncherNetworkRequestScopeCurrent(requestScope)
      && state.mxH2iLeaseDrawer?.userId === userId
      && state.mxH2iLeaseDrawer?.productId === productId) {
      state.mxH2iLeaseDrawer.accessLoading = false;
      renderMxH2iLeaseDrawer();
    }
  }
}

async function saveMxH2iProductUserAccess(blocked) {
  const drawer = state.mxH2iLeaseDrawer;
  if (!drawer?.userId || drawer.actionBusy) return;
  const userId = drawer.userId;
  const productId = drawer.productId;
  if (!productId
    || productId === LAUNCHER_NETWORK_ALL_PRODUCTS
    || launcherNetworkSelectedProductId() !== productId) return;
  const requestScope = captureLauncherNetworkRequestScope();
  const displayName = launcherProductDisplayName(productId, launcherProductById(productId));
  drawer.actionBusy = true;
  drawer.feedback = {
    kind: 'info',
    message: blocked ? `Banning this user from ${displayName}…` : `Removing the ${displayName} user ban…`
  };
  renderMxH2iLeaseDrawer();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(productId)}/users/${encodeURIComponent(userId)}/access`, {
      method: 'POST',
      body: {
        blocked,
        reason: String(drawer.reason || '').trim() || null,
        requestedBy: 'desktop-admin',
        requestId: `desktop-launcher-network-user-access-${Date.now()}`
      }
    });
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return;
    const access = {
      ...(drawer.productUserAccess || {}),
      ...(mxH2iProductUserAccessFromPayload(payload) || {})
    };
    const activeDrawer = state.mxH2iLeaseDrawer?.userId === userId
      && state.mxH2iLeaseDrawer?.productId === productId
      && launcherNetworkSelectedProductId() === productId
      ? state.mxH2iLeaseDrawer
      : null;
    if (activeDrawer) {
      activeDrawer.productUserAccess = access;
      activeDrawer.confirmation = null;
      activeDrawer.feedback = {
        kind: 'success',
        message: blocked
          ? `Banned from ${displayName}. ${access?.controlPlane?.releasedLeaseCount || 0} control-plane lease(s) released; WireGuard peer removal is not claimed.`
          : `${displayName} user ban removed. No lease or WireGuard peer was recreated.`
      };
    }
    await refreshAppCenterNetwork();
  } catch (error) {
    if (isLauncherNetworkRequestScopeCurrent(requestScope)
      && state.mxH2iLeaseDrawer?.userId === userId
      && state.mxH2iLeaseDrawer?.productId === productId) {
      state.mxH2iLeaseDrawer.feedback = { kind: 'error', message: error.message };
    }
  } finally {
    if (isLauncherNetworkRequestScopeCurrent(requestScope)
      && state.mxH2iLeaseDrawer?.userId === userId
      && state.mxH2iLeaseDrawer?.productId === productId) {
      state.mxH2iLeaseDrawer.actionBusy = false;
      renderMxH2iLeaseDrawer();
    }
  }
}

function renderMxH2iLeaseDrawer() {
  if (!mxH2iLeaseDrawer || !mxH2iLeaseBackdrop) return;
  const drawer = state.mxH2iLeaseDrawer;
  if (!drawer) {
    mxH2iLeaseDrawer.hidden = true;
    mxH2iLeaseBackdrop.hidden = true;
    return;
  }
  const lease = mxH2iLeaseForDrawer(drawer.leaseKey);
  if (!lease) {
    closeMxH2iLeaseDrawer({ restoreFocus: false });
    return;
  }
  const previousFocusKey = mxH2iLeaseDrawer.contains(document.activeElement)
    ? document.activeElement?.dataset?.mxH2iDrawerFocus || null
    : null;
  const identity = mxH2iLeaseIdentityGroup(lease);
  const employee = identity === 'employee' && Boolean(drawer.userId);
  const productId = drawer.productId;
  const product = launcherProductById(productId);
  const productDisplayName = launcherProductDisplayName(productId, product);
  const productSelected = launcherNetworkSelectedProductId() === productId;
  const access = drawer.productUserAccess;
  const blocked = access?.blocked === true;
  const displaySubject = access?.displayName
    || (mxH2iTopologyLeaseGroup(lease) === 'feishu'
      ? lease.userDisplayName || '姓名不可用'
      : access?.account || lease.userAccount || mxH2iLeaseSubject(lease));
  const displayAccount = [...new Set([
    String(access?.account || '').trim(),
    String(lease.userAccount || '').trim(),
    String(lease.userId || '').trim(),
    String(drawer.userId || '').trim()
  ].filter(Boolean))].join(' · ');
  const nextAction = blocked ? 'unban' : 'ban';
  const runtimePeerRemoval = access?.runtimePeerRemoval || null;
  const hasLeaseRecord = Boolean(lease.leaseId || lease.leaseIp || lease.installId || access?.lastLease);
  const observedAt = mxH2iLeaseObservedAt(lease);
  const recordUpdatedAt = mxH2iLeaseRecordUpdatedAt(lease);
  const expiresAt = mxH2iLeaseExpiryAt(lease);
  mxH2iLeaseBackdrop.hidden = false;
  mxH2iLeaseDrawer.hidden = false;
  mxH2iLeaseDrawer.innerHTML = `
    <div class="app-editor-form mx-h2i-lease-drawer-layout">
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">${hasLeaseRecord ? `${escapeHtml(productDisplayName)} Connection` : `${escapeHtml(productDisplayName)} User Access`}</span>
          <h2 id="mx-h2i-lease-drawer-title">${escapeHtml(displaySubject)}</h2>
          <p>${hasLeaseRecord
            ? `${escapeHtml(lease.leaseIp || '-')} · static control-plane lease · ${escapeHtml(mxH2iLeaseIdentityLabel(lease))}`
            : `No lease allocated · product-scoped user access · ${escapeHtml(mxH2iLeaseIdentityLabel(lease))}`}</p>
        </div>
        <button class="secondary-button app-drawer-close" type="button" data-mx-h2i-lease-drawer-close data-mx-h2i-drawer-focus="close-header">Close</button>
      </header>
      <div class="app-drawer-scroll">
        <div class="mx-h2i-static-data-notice" role="note">
          ${hasLeaseRecord ? `
            <strong>Lease record ≠ live tunnel</strong>
            <span>This drawer does not call a lease “online” without runtime WireGuard telemetry. Enrollment source IP is not the observed NAT endpoint.</span>
          ` : `
            <strong>No lease allocated</strong>
            <span>This user-access record remains visible so the product-scoped ${escapeHtml(productDisplayName)} ban can be safely reviewed or removed. No connection or released lease is inferred.</span>
          `}
        </div>
        <div class="mx-h2i-lease-drawer-summary">
          <article><span>Identity</span><strong>${escapeHtml(mxH2iLeaseIdentityLabel(lease))}</strong><small>${escapeHtml(displayAccount || 'no user identity')}</small></article>
          <article><span>Assigned IP</span><strong>${hasLeaseRecord ? escapeHtml(lease.leaseIp || '-') : 'no lease allocated'}</strong><small>${hasLeaseRecord ? escapeHtml(lease.status || 'active') : 'user access only'}</small></article>
          <article><span>Source IP</span><strong>${hasLeaseRecord ? escapeHtml(mxH2iLeaseSourceIp(lease)) : 'not recorded'}</strong><small>${hasLeaseRecord ? 'enrollment / renewal HTTP' : 'no enrollment lease'}</small></article>
          <article><span>ProductNetwork</span><strong>${escapeHtml(productDisplayName)}</strong><small>${escapeHtml(productId)} · VIP ${escapeHtml(product?.serviceVip || 'not recorded')}</small></article>
        </div>
        <section class="app-drawer-section">
          <div class="app-section-title"><span>01</span><strong>${hasLeaseRecord ? 'Connection identity' : 'User access identity'}</strong></div>
          <dl class="mx-h2i-lease-detail-grid">
            <div><dt>User / subject</dt><dd>${escapeHtml(displaySubject)}</dd></div>
            <div><dt>User account</dt><dd>${escapeHtml(access?.account || lease.userAccount || '-')}</dd></div>
            <div><dt>User ID</dt><dd>${escapeHtml(lease.userId || drawer.userId || '-')}</dd></div>
            <div><dt>Lease ID</dt><dd>${escapeHtml(lease.leaseId || '-')}</dd></div>
            <div><dt>Install ID</dt><dd>${escapeHtml(lease.installId || '-')}</dd></div>
            <div><dt>Device ID</dt><dd>${escapeHtml(lease.deviceId || '-')}</dd></div>
            <div><dt>Device</dt><dd>${escapeHtml(mxH2iLeaseDevice(lease))}</dd></div>
            <div><dt>Platform</dt><dd>${escapeHtml(mxH2iLeasePlatform(lease))}</dd></div>
          </dl>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title"><span>02</span><strong>Observation &amp; lifecycle</strong></div>
          <dl class="mx-h2i-lease-detail-grid">
            <div><dt>Last runtime observation</dt><dd>${escapeHtml(observedAt ? formatTime(observedAt) : 'not observed')}</dd></div>
            <div><dt>Record updated</dt><dd>${escapeHtml(recordUpdatedAt ? formatTime(recordUpdatedAt) : '-')}</dd></div>
            <div><dt>Expires</dt><dd>${escapeHtml(expiresAt ? formatTime(expiresAt) : '-')}</dd></div>
            <div><dt>Observed NAT endpoint</dt><dd>not observed</dd></div>
          </dl>
        </section>
        <section class="app-drawer-section mx-h2i-control-section">
          <div class="app-section-title"><span>03</span><strong>${escapeHtml(productDisplayName)} user access</strong></div>
          ${!productSelected ? `
            <div class="mx-h2i-product-access-state">
              <span class="health-chip" data-health="ready">read only</span>
              <p>All-products mode never mutates anonymous policy or user access. Select <strong>${escapeHtml(productDisplayName)}</strong> first; other ProductNetworks remain unchanged.</p>
            </div>
            <button class="primary-button" type="button" data-mx-h2i-drawer-select-product="${escapeHtml(productId)}" data-mx-h2i-drawer-focus="select-product">Manage ${escapeHtml(productDisplayName)}</button>
          ` : employee ? `
            <div class="mx-h2i-product-access-state">
              <span class="health-chip" data-health="${blocked ? 'blocked' : 'passed'}">${drawer.accessLoading ? 'checking' : blocked ? 'banned' : 'allowed'}</span>
              <p>Only <strong>${escapeHtml(productId)}</strong> is changed. Other ProductNetworks are not affected. A ban releases matching control-plane leases, but does not claim the WireGuard peer has been removed.</p>
            </div>
            ${drawer.accessError ? `<div class="feedback error">${escapeHtml(drawer.accessError)}</div>` : ''}
            ${drawer.feedback ? `<div class="feedback ${escapeHtml(drawer.feedback.kind || 'info')}">${escapeHtml(drawer.feedback.message || '')}</div>` : ''}
            ${runtimePeerRemoval ? `
              <div class="mx-h2i-runtime-removal-state">
                <strong>Runtime peer removal: ${escapeHtml(runtimePeerRemoval.status || 'not-performed')}</strong>
                <span>${escapeHtml(runtimePeerRemoval.message || 'No runtime peer removal was claimed.')}</span>
              </div>
            ` : ''}
            ${drawer.confirmation === nextAction ? `
              <div class="mx-h2i-access-confirmation" role="alert">
                <strong>${blocked ? `Confirm unban from ${escapeHtml(productDisplayName)}?` : `Confirm ban from ${escapeHtml(productDisplayName)}?`}</strong>
                <span>${blocked ? 'This restores admission only; it does not recreate a lease or peer.' : `This blocks ${escapeHtml(productDisplayName)} admission and releases matching active control-plane leases. Runtime peer removal remains separate.`}</span>
                <label><span>Reason (optional)</span><input data-mx-h2i-access-reason data-mx-h2i-drawer-focus="access-reason" value="${escapeHtml(drawer.reason || '')}" placeholder="Operator reason" /></label>
                <div class="action-row">
                  <button class="${blocked ? 'primary-button' : 'secondary-button danger-button'}" type="button" data-mx-h2i-access-confirm="${escapeHtml(nextAction)}" data-mx-h2i-drawer-focus="access-confirm" ${drawer.actionBusy ? 'disabled' : ''}>${drawer.actionBusy ? 'Working…' : blocked ? 'Confirm unban' : 'Confirm ban'}</button>
                  <button class="secondary-button" type="button" data-mx-h2i-access-cancel data-mx-h2i-drawer-focus="access-cancel" ${drawer.actionBusy ? 'disabled' : ''}>Cancel</button>
                </div>
              </div>
            ` : `
              <button class="${blocked ? 'secondary-button' : 'secondary-button danger-button'}" type="button" data-mx-h2i-access-request="${escapeHtml(nextAction)}" data-mx-h2i-drawer-focus="access-request" ${drawer.accessLoading || drawer.actionBusy || !access ? 'disabled' : ''}>${blocked ? `Unban from ${escapeHtml(productDisplayName)}` : `Ban from ${escapeHtml(productDisplayName)}`}</button>
            `}
          ` : `
            <div class="mx-h2i-product-access-state">
              <span class="health-chip" data-health="ready">anonymous</span>
              <p>This record has no user identity. Reliable single-client ban is not available until peer-safe revoke exists. Manage new anonymous admission with the ${escapeHtml(productDisplayName)} ProductNetwork policy.</p>
            </div>
            <button class="secondary-button" type="button" data-mx-h2i-drawer-open-policy data-mx-h2i-drawer-focus="anonymous-policy">Open ${escapeHtml(productDisplayName)} anonymous policy</button>
          `}
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title"><span>04</span><strong>Runtime controls</strong></div>
          <p class="app-section-copy">These actions remain unavailable until their runtime telemetry and safe data-plane reconciliation backends exist. No disabled control reports success.</p>
          <div class="mx-h2i-future-controls">
            <button class="secondary-button" type="button" disabled title="Requires peer-safe WG removal and admission reconciliation">Disconnect WG peer</button>
            <button class="secondary-button" type="button" disabled title="Requires a timestamped runtime telemetry sampler">Live speed</button>
            <button class="secondary-button" type="button" disabled title="Traffic policy enforcement backend is not available">Traffic limits</button>
            <button class="secondary-button" type="button" disabled title="Port policy backend is not available">Port policy</button>
          </div>
        </section>
      </div>
      <footer class="app-drawer-actions">
        <span class="user-drawer-action-spacer"></span>
        <button class="secondary-button" type="button" data-mx-h2i-lease-drawer-close data-mx-h2i-drawer-focus="close-footer">Close</button>
      </footer>
    </div>
  `;
  for (const close of mxH2iLeaseDrawer.querySelectorAll('[data-mx-h2i-lease-drawer-close]')) {
    close.addEventListener('click', () => closeMxH2iLeaseDrawer());
  }
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-drawer-open-policy]')?.addEventListener('click', () => {
    closeMxH2iLeaseDrawer();
    requestAnimationFrame(() => document.getElementById('mx-h2i-policy')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  });
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-drawer-select-product]')?.addEventListener('click', (event) => {
    const leaseKey = drawer.leaseKey;
    const nextProductId = event.currentTarget.dataset.mxH2iDrawerSelectProduct;
    selectLauncherNetworkProduct(nextProductId);
    renderAppCenterShell();
    requestAnimationFrame(() => openMxH2iLeaseDrawer(leaseKey, nextProductId));
  });
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-access-request]')?.addEventListener('click', (event) => {
    if (!state.mxH2iLeaseDrawer) return;
    state.mxH2iLeaseDrawer.confirmation = event.currentTarget.dataset.mxH2iAccessRequest;
    state.mxH2iLeaseDrawer.feedback = null;
    renderMxH2iLeaseDrawer();
    mxH2iLeaseDrawer.querySelector('[data-mx-h2i-access-confirm]')?.focus();
  });
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-access-cancel]')?.addEventListener('click', () => {
    if (!state.mxH2iLeaseDrawer) return;
    state.mxH2iLeaseDrawer.confirmation = null;
    renderMxH2iLeaseDrawer();
    mxH2iLeaseDrawer.querySelector('[data-mx-h2i-access-request]')?.focus();
  });
  mxH2iLeaseDrawer.querySelector('[data-mx-h2i-access-confirm]')?.addEventListener('click', (event) => {
    if (!state.mxH2iLeaseDrawer) return;
    state.mxH2iLeaseDrawer.reason = mxH2iLeaseDrawer.querySelector('[data-mx-h2i-access-reason]')?.value || '';
    void saveMxH2iProductUserAccess(event.currentTarget.dataset.mxH2iAccessConfirm === 'ban');
  });
  if (previousFocusKey) {
    const replacement = mxH2iLeaseDrawer.querySelector(`[data-mx-h2i-drawer-focus="${previousFocusKey}"]`);
    if (replacement && !replacement.disabled) replacement.focus();
    else mxH2iLeaseDrawer.querySelector('[data-mx-h2i-lease-drawer-close]')?.focus();
  }
}

function bindStandaloneAnonymousPolicyControls(root) {
  const save = root.querySelector('[data-standalone-anonymous-policy-save]');
  if (save) save.addEventListener('click', () => void saveStandaloneAnonymousPolicy(root, save.dataset.productId));
}

async function saveStandaloneAnonymousPolicy(root, productId) {
  if (state.anonymousPolicyBusyProductId) return;
  const normalizedProductId = normalizeLauncherProductId(productId);
  const current = launcherProductById(normalizedProductId);
  if (!current) {
    state.anonymousPolicyFeedback = {
      productId: normalizedProductId,
      kind: 'error',
      message: `${normalizedProductId} ProductNetwork policy is unavailable. Refresh data before saving.`
    };
    renderSelectedAppDetail();
    return;
  }
  const policyValue = root.querySelector('[data-standalone-anonymous-policy]')?.value;
  const visibilityValue = root.querySelector('[data-standalone-anonymous-visibility]')?.value;
  const anonymousEnrollmentPolicy = ['enabled', 'drain', 'disabled'].includes(policyValue) ? policyValue : 'enabled';
  const anonymousUiVisibility = ['primary', 'advanced', 'hidden'].includes(visibilityValue)
    ? visibilityValue
    : anonymousUiVisibilityForProduct(current);
  const requestScope = captureLauncherNetworkRequestScope();
  state.anonymousPolicyBusyProductId = normalizedProductId;
  state.anonymousPolicyFeedback = {
    productId: normalizedProductId,
    kind: 'info',
    message: `Saving ${normalizedProductId} anonymous policy without changing leases or peers.`
  };
  renderSelectedAppDetail();
  try {
    const payload = await fetchJson(`/internal/v1/launcher-network/products/${encodeURIComponent(normalizedProductId)}`, {
      method: 'POST',
      body: {
        anonymousEnrollmentPolicy,
        anonymousUiVisibility,
        requestedBy: 'desktop-admin',
        requestId: `desktop-anonymous-policy-${Date.now()}`
      }
    });
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return;
    upsertLocalLauncherProduct({
      ...current,
      ...(payload?.product || {}),
      productId: normalizedProductId,
      anonymousEnrollmentPolicy: payload?.product?.anonymousEnrollmentPolicy || anonymousEnrollmentPolicy,
      anonymousUiVisibility: payload?.product?.anonymousUiVisibility || anonymousUiVisibility
    });
    if (state.mxH2iAnonymousQuickConfirmation?.productId === normalizedProductId) {
      state.mxH2iAnonymousQuickConfirmation = null;
    }
    state.anonymousPolicyFeedback = {
      productId: normalizedProductId,
      kind: 'success',
      message: `${launcherProductDisplayName(normalizedProductId, payload?.product)} saved: ${anonymousEnrollmentPolicy} / ${anonymousUiVisibility}. Existing leases and peers were not changed.`
    };
  } catch (error) {
    if (!isLauncherNetworkRequestScopeCurrent(requestScope)) return;
    state.anonymousPolicyFeedback = { productId: normalizedProductId, kind: 'error', message: error.message };
  } finally {
    if (isLauncherNetworkRequestScopeCurrent(requestScope)) {
      state.anonymousPolicyBusyProductId = null;
      renderSelectedAppDetail();
    }
  }
}

function openDomesticSetupFromServiceVip(app) {
  const smoke = launcherServiceVipSmokeForApp(app);
  const cidrCheck = asArray(smoke?.checks).find((check) => check.checkId === 'domestic-product-cidrs') || null;
  const domesticSiteId = smoke?.domesticSiteId || 'domestic-main';
  state.launcherServiceVipSetupHint = {
    appId: smoke?.appId || app?.appId || '',
    displayName: smoke?.displayName || app?.displayName || app?.appId || 'Launcher app',
    domesticSiteId,
    serviceVip: smoke?.serviceVip || null,
    dnsHost: smoke?.dnsHost || null,
    expectedProductRelayCidrs: cidrCheck?.expected || null,
    productRelayCidrs: cidrCheck?.actual || null
  };
  state.selectedSiteId = domesticSiteId;
  state.preferredActionFocus = {
    actionIds: [
      'site-slot.domestic-wg.materialize',
      'site-slot.apply.confirm',
      'site-slot.runner.remote-ssh',
      'site-slot.worker-job.create',
      'site-slot.worker-run.remote-ssh-gate',
      'site-slot.worker-run.remote-ssh-execute',
      'site-slot.worker-run.domestic-relay-readonly-probe'
    ]
  };
  setActiveView('admin', {
    menu: 'operations',
    section: 'deployment',
    subsection: 'domestic',
    deploymentKind: 'domestic'
  });
}

async function syncLauncherServiceVipDomesticCidrs(siteId, appId) {
  const domesticSiteId = siteId || 'domestic-main';
  if (state.launcherServiceVipCidrSyncBusy) return;
  state.launcherServiceVipCidrSyncBusy = domesticSiteId;
  state.launcherServiceVipCidrSyncFeedback = {
    appId,
    kind: 'info',
    message: `Syncing Domestic product CIDRs for ${domesticSiteId}.`,
    detail: ''
  };
  renderSelectedAppDetail();
  try {
    const payload = await fetchJson('/internal/v1/admin/launcher-service-vip-smokes/domestic-product-cidrs/sync', {
      method: 'POST',
      body: {
        siteId: domesticSiteId,
        requestedBy: 'desktop-admin',
        requestId: `desktop-launcher-service-vip-cidr-sync-${Date.now()}`
      }
    });
    const result = payload.domesticProductCidrSync || {};
    const added = asArray(result.addedProductRelayCidrs).join(', ') || 'none';
    const finalCidrs = asArray(result.productRelayCidrs).join(', ') || '-';
    const nextActions = asArray(result.nextActions).join(' ');
    const blockedReasons = asArray(result.blockedReasons).join(' ');
    state.launcherServiceVipCidrSyncFeedback = {
      appId,
      kind: result.status === 'blocked' ? 'error' : 'success',
      message: result.status === 'blocked'
        ? 'Domestic CIDR sync blocked.'
        : result.changed
        ? `Domestic CIDRs synced: added ${added}.`
        : `Domestic CIDRs already cover this site.`,
      detail: [blockedReasons, `final ${finalCidrs}`, nextActions].filter(Boolean).join(' / ')
    };
    await refreshAppCenterNetwork();
    const refreshError = state.appCenterAppsError || state.launcherProductsError;
    if (refreshError) {
      state.launcherServiceVipCidrSyncFeedback.kind = result.status === 'blocked' ? 'error' : 'warning';
      state.launcherServiceVipCidrSyncFeedback.detail += ` / 目录刷新失败：${refreshError}。请重试刷新目录，无需重复同步 CIDRs。`;
    }
  } catch (error) {
    state.launcherServiceVipCidrSyncFeedback = {
      appId,
      kind: 'error',
      message: error.message,
      detail: ''
    };
  } finally {
    state.launcherServiceVipCidrSyncBusy = null;
    renderSelectedAppDetail();
  }
}

async function reconcileLauncherServiceVip(siteId, appId) {
  const domesticSiteId = siteId || 'domestic-main';
  const reconcileKey = appId || domesticSiteId;
  if (state.launcherServiceVipReconcileBusy) return;
  state.launcherServiceVipReconcileBusy = reconcileKey;
  state.launcherServiceVipCidrSyncFeedback = {
    appId,
    kind: 'info',
    message: `Syncing and applying Service VIP network for ${domesticSiteId}.`,
    detail: 'Updating Config Center, re-materializing Domestic WG, applying Domestic runtime, and applying the Internal service peer.'
  };
  renderSelectedAppDetail();
  try {
    const payload = await fetchJson('/internal/v1/admin/launcher-service-vip-smokes/reconcile', {
      method: 'POST',
      body: {
        siteId: domesticSiteId,
        appId,
        applyDomesticRuntime: true,
        applyInternalServicePeer: true,
        requestedBy: 'desktop-admin',
        requestId: `desktop-launcher-service-vip-reconcile-${Date.now()}`
      }
    });
    const reconcile = payload.reconcile || {};
    state.launcherServiceVipCidrSyncFeedback = {
      appId,
      kind: reconcile.status === 'passed' ? 'success' : ['ready', 'warning'].includes(reconcile.status) ? 'warning' : 'error',
      message: reconcile.status === 'passed'
        ? 'Service VIP network applied.'
        : `Service VIP reconcile ${reconcile.status || 'finished'}.`,
      detail: summarizeServiceVipReconcile(reconcile)
    };
    await refreshAppCenterNetwork();
  } catch (error) {
    state.launcherServiceVipCidrSyncFeedback = {
      appId,
      kind: 'error',
      message: error.message,
      detail: ''
    };
  } finally {
    state.launcherServiceVipReconcileBusy = null;
    renderSelectedAppDetail();
  }
}

function summarizeServiceVipReconcile(reconcile) {
  const steps = asArray(reconcile?.steps)
    .map((step) => `${step.label || step.stepId}: ${step.status || 'unknown'}`)
    .join(' / ');
  const blocked = asArray(reconcile?.blockedReasons).join(' / ');
  const next = asArray(reconcile?.nextActions).join(' / ');
  return [steps, blocked, next].filter(Boolean).join(' / ');
}

function launcherServiceVipSmokeForApp(app) {
  const appId = normalizeLauncherProductId(app?.appId || '');
  const productId = productNetworkIdForApp(app || {});
  return asArray(state.launcherServiceVipSmokes)
    .find((smoke) => smoke?.appId === appId || smoke?.productId === productId)
    || null;
}

function renderSelectedAppServiceVipSmoke(app) {
  const smoke = launcherServiceVipSmokeForApp(app);
  if (!smoke) {
    const message = state.launcherServiceVipSmokesError
      ? `Service VIP smoke unavailable: ${state.launcherServiceVipSmokesError}`
      : 'Waiting for dashboard service VIP smoke.';
    return `
      <section class="app-workbench-panel app-service-vip-smoke">
        <div class="app-workbench-panel-head">
          <span>VIP</span>
          <strong>Service VIP materialization</strong>
        </div>
        <div class="empty-state">${escapeHtml(message)}</div>
      </section>
    `;
  }
  const status = smoke.status || 'warning';
  const checks = asArray(smoke.checks);
  const cidrBlocked = checks.some((check) => check.checkId === 'domestic-product-cidrs' && check.status === 'blocked');
  const isBrokerSession = smoke.networkScope === 'broker-session' || smoke.launcherMode === 'embed';
  const syncBusy = state.launcherServiceVipCidrSyncBusy === smoke.domesticSiteId;
  const reconcileBusy = state.launcherServiceVipReconcileBusy === smoke.appId || state.launcherServiceVipReconcileBusy === smoke.domesticSiteId;
  const needsProductNetworkReconcile = status !== 'passed';
  const syncFeedback = state.launcherServiceVipCidrSyncFeedback;
  const feedbackVisible = syncFeedback && (!syncFeedback.appId || syncFeedback.appId === smoke.appId);
  return `
    <section class="app-workbench-panel app-service-vip-smoke">
      <div class="app-workbench-panel-head">
        <span>VIP</span>
        <strong>Service VIP materialization</strong>
        <mark data-kind="${escapeHtml(status === 'passed' ? 'system' : status === 'blocked' ? 'custom' : 'muted')}">${escapeHtml(status)}</mark>
      </div>
      <p class="profile-feedback" data-kind="${escapeHtml(status === 'passed' ? 'success' : status === 'blocked' ? 'error' : 'warning')}">${escapeHtml(smoke.summary || '')}</p>
      ${feedbackVisible ? `
        <p class="profile-feedback" data-kind="${escapeHtml(syncFeedback.kind || 'info')}">
          ${escapeHtml(syncFeedback.message || '')}${syncFeedback.detail ? ` / ${escapeHtml(syncFeedback.detail)}` : ''}
        </p>
      ` : ''}
      <div class="app-workbench-facts">
        <span><strong>${escapeHtml(isBrokerSession ? 'broker-session' : smoke.serviceVip || '-')}</strong><small>network scope</small></span>
        <span><strong>${escapeHtml(smoke.channelProductId || '-')}</strong><small>channel</small></span>
        <span><strong>${escapeHtml(smoke.dnsHost || '-')}</strong><small>dns host</small></span>
        <span><strong>${escapeHtml(smoke.upstreamUrl || '-')}</strong><small>gateway upstream</small></span>
        <span><strong>${escapeHtml(smoke.latestLeaseIp || '-')}</strong><small>${escapeHtml(isBrokerSession ? 'channel lease' : 'latest lease')}</small></span>
      </div>
      ${cidrBlocked ? `
        <div class="product-network-actions">
          <button
            class="secondary-button"
            type="button"
            data-service-vip-sync-domestic-cidrs="${escapeHtml(smoke.domesticSiteId || 'domestic-main')}"
            data-service-vip-sync-app="${escapeHtml(smoke.appId || '')}"
            ${syncBusy || reconcileBusy ? 'disabled' : ''}
          >${syncBusy ? 'Syncing CIDRs' : 'Sync Domestic CIDRs'}</button>
          <span>Update Config Center productRelayCidrs from registered standalone ProductNetwork ranges.</span>
        </div>
      ` : ''}
      ${needsProductNetworkReconcile ? `
        <div class="product-network-actions">
          <button
            class="primary-button"
            type="button"
            data-service-vip-reconcile
            data-service-vip-reconcile-site="${escapeHtml(smoke.domesticSiteId || 'domestic-main')}"
            data-service-vip-reconcile-app="${escapeHtml(smoke.appId || '')}"
            ${syncBusy || reconcileBusy ? 'disabled' : ''}
          >${reconcileBusy ? 'Applying Service VIP' : 'Sync & Apply Service VIP'}</button>
          <button
            class="secondary-button"
            type="button"
            data-service-vip-open-domestic-setup
            ${reconcileBusy ? 'disabled' : ''}
          >Open Domestic Setup</button>
          <span>One product-level reconcile: CIDR sync, Domestic WG artifact, Domestic runtime, and Internal service peer.</span>
        </div>
      ` : ''}
      <div class="app-permission-rows">
        ${checks.map((check) => `
          <article>
            <strong>${escapeHtml(check.label || check.checkId || '-')}</strong>
            <span>${escapeHtml(check.detail || '-')}</span>
            <small>${escapeHtml([check.expected && `expect ${check.expected}`, check.actual && `actual ${check.actual}`].filter(Boolean).join(' / ') || check.status || '-')}</small>
          </article>
        `).join('')}
      </div>
      <div class="app-feature-chips">
        ${asArray(smoke.nextActions).map((action) => `<span>${escapeHtml(action)}</span>`).join('')}
      </div>
    </section>
  `;
}

function renderRbacPanel() {
  const roles = asArray(state.userCenter.roles);
  const rows = roles.map((role) => [
    role.displayName || role.roleId,
    role.roleId,
    asArray(role.scopes).slice(0, 5).join(' / ') || '-',
    `${asArray(role.scopes).length} scopes`
  ]);
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Role and scope catalog</h4>
          <p>权限中心定义 Internal 的功能权限结构：角色只是人可读分组，真正门禁使用 scope、resource、action 和 evidence 绑定。</p>
        </div>
        <span>${escapeHtml(String(roles.length))} roles</span>
      </div>
      ${roles.length ? `
        <div class="foundation-table rbac-role-table">
          <article class="foundation-table-row is-header">
            <strong>Role</strong>
            <span>Role ID</span>
            <span>Representative scopes</span>
            <small>Coverage</small>
          </article>
          ${rows.map((row) => `
            <article class="foundation-table-row">
              <strong>${escapeHtml(row[0])}</strong>
              <span>${escapeHtml(row[1])}</span>
              <span>${escapeHtml(row[2])}</span>
              <small>${escapeHtml(row[3])}</small>
            </article>
          `).join('')}
        </div>
      ` : '<div class="empty-state">No roles loaded. Bootstrap User Center first.</div>'}
    </section>
    <section class="foundation-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Access standard</h4>
          <p>权限不是后台手工猜出来的，系统要把功能结构以 manifest / E2E / SDK 契约上报。</p>
        </div>
      </div>
      ${renderFoundationRows([
        ['Subject', 'user / service-account / device / anonymous install', 'User Center'],
        ['Resource', 'system.module.object, such as oversea.subscription', 'Permission registry'],
        ['Action', 'read / use / create / approve / rollback / release', 'RBAC scope'],
        ['Gate', 'risk level + confirmation + test evidence', 'Action Gates']
      ])}
    </section>
  `;
}

function renderPermissionRegistryPanel() {
  const rows = [
    ['Launcher Runtime', 'launcher.runtime.v1', 'login, device, AppCenter host, network profile, forced update'],
    ['AppCenter', 'appcenter.app.v1', 'install, skip update, gray channel, release evidence'],
    ['H2O', 'h2o.application.v1', 'consume Launcher Network, app config, e2e result'],
    ['Oversea Access', 'oversea.access.v1', 'issue subscription, rotate password, select site group, revoke user'],
    ['Domestic Relay', 'domestic.relay.v1', 'lease peer, DNS/H2I path, relay evidence'],
    ['External System', 'external.manifest.v1', 'reported modules, scopes, tests, release policy']
  ];
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Permission registry</h4>
          <p>接入系统维护完整权限功能结构，Internal 根据这份结构做授权、灰度、发版、门禁和审计。</p>
        </div>
        <span>manifest-driven</span>
      </div>
      <div class="foundation-table permission-registry-table">
        <article class="foundation-table-row is-header">
          <strong>System</strong>
          <span>Manifest</span>
          <small>Functional permissions</small>
        </article>
        ${rows.map((row) => `
          <article class="foundation-table-row">
            <strong>${escapeHtml(row[0])}</strong>
            <span>${escapeHtml(row[1])}</span>
            <small>${escapeHtml(row[2])}</small>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderExternalSystemContractPanel() {
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>External onboarding contract</h4>
          <p>MX-Launcher 对自有系统和外部接入系统提供同一条测试、发版、权限和证据链路。</p>
        </div>
        <span>SDK Gateway</span>
      </div>
      <div class="foundation-contract-grid">
        ${[
          ['1. Declare', '系统提交权限树、API surface、E2E 契约和发布资产定义。'],
          ['2. Test', 'E2E Gate 运行 synthetic probe、截图、runner output、配置快照。'],
          ['3. Authorize', 'RBAC 将 role/scope/resource/action 绑定到用户、服务账号或设备。'],
          ['4. Release', 'Release Center 按权限对象做灰度、回滚、跳过和强制策略。'],
          ['5. Observe', 'Observability 把用户行为、系统日志和证据挂回同一 subject。']
        ].map((item) => `
          <article class="foundation-contract-card">
            <strong>${escapeHtml(item[0])}</strong>
            <span>${escapeHtml(item[1])}</span>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderConfigCenterPanel(overview) {
  const rows = [
    ['Secret References', `${asArray(state.secretCenter.references).length} refs`, '只保存 provider/ref/consumer/exposure 元数据，不保存密钥明文。'],
    ['SSH Profiles', `${asArray(state.sshProfiles).length} profiles`, 'Remote SSH runner、host key、identity、site binding。'],
    ['Runtime Policies', `${asArray(state.awxRuntimePolicies).length} feature gates`, '远程执行、artifact push、rollback、AWX optional gate。'],
    ['Subscription Defaults', `${overview.siteSlotPlans || 0} site plans`, 'hysteria2 port、DNS、rate limit、mihomo YAML 模板。'],
    ['Config Snapshots', `${overview.configPolicySnapshots || 0} snapshots`, '每次下发、测试和发布都保存可回滚快照。']
  ];
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Config Center authority</h4>
          <p>站点配置、SSH Profile、订阅模板和 runtime feature policy 都由 Internal 保存，slot 只接收 materialized artifact。</p>
        </div>
        <span>${escapeHtml(String(overview.configPolicySnapshots || 0))} snapshots</span>
      </div>
      ${renderFoundationRows(rows)}
    </section>
    ${renderSecretCenterPanel()}
    ${renderDomesticRuntimeConfigPanel()}
    ${renderLauncherProductNetworksPanel()}
    <section class="foundation-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Remote execution source</h4>
          <p>Oversea 默认使用 Remote SSH runner；AWX 只作为已有企业自动化平台的可选 adapter。</p>
        </div>
      </div>
      ${renderFoundationRows([
        ['Default path', 'Internal -> Remote SSH runner -> worker job -> artifact -> Docker hysteria2', 'active'],
        ['AWX adapter', 'Internal -> AWX inventory/credential/job template', 'optional'],
        ['Evidence', 'plan, preflight, runner session, worker report, remote stdout/stderr', 'required']
      ])}
    </section>
  `;
}

function renderSecretCenterPanel() {
  const center = state.secretCenter;
  const providers = asArray(center.providers);
  const references = asArray(center.references);
  const runtime = asArray(center.runtimeBindings).find((item) => item.secretRefId === 'secretref_release_oss') || null;
  const runtimeReady = runtime?.status === 'ready';
  const providerOptions = providers.length
    ? providers.map((provider) => `<option value="${escapeHtml(provider.providerId)}">${escapeHtml(provider.name)} (${escapeHtml(provider.kind)})</option>`).join('')
    : '<option value="">Create a provider first</option>';
  return `
    <section class="foundation-panel foundation-wide secret-center-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Secret Center</h4>
          <p>这里只登记 Secret Provider 和引用关系；AccessKey、token、password、private key 不进入 Config Center/Postgres。</p>
        </div>
        <span>${runtimeReady ? 'release OSS ready' : 'release OSS blocked'}</span>
      </div>
      ${center.error ? `<div class="feedback error">${escapeHtml(center.error)}</div>` : ''}
      <div class="foundation-operation-grid">
        <label class="form-field">
          <span>Provider ID</span>
          <input data-secret-provider-field="providerId" autocomplete="off" value="secretprov_alibaba_kms" />
        </label>
        <label class="form-field">
          <span>Provider Name</span>
          <input data-secret-provider-field="name" autocomplete="off" value="Alibaba KMS Secrets Manager" />
        </label>
        <label class="form-field compact-field">
          <span>Kind</span>
          <select data-secret-provider-field="kind">
            <option value="alibaba-kms">alibaba-kms</option>
            <option value="kubernetes">kubernetes</option>
            <option value="vault">vault</option>
          </select>
        </label>
        <label class="form-field compact-field">
          <span>Status</span>
          <select data-secret-provider-field="status">
            <option value="active">active</option>
            <option value="paused">paused</option>
          </select>
        </label>
        <label class="form-field">
          <span>Region</span>
          <input data-secret-provider-field="region" autocomplete="off" placeholder="cn-hangzhou" />
        </label>
        <label class="form-field wide-field">
          <span>Endpoint (metadata)</span>
          <input data-secret-provider-field="endpoint" autocomplete="off" placeholder="KMS/Vault endpoint; no credentials" />
        </label>
        <label class="form-field">
          <span>Auth Mode</span>
          <select data-secret-provider-field="authMode">
            <option value="ecs-ram-role">ecs-ram-role</option>
            <option value="rrsa">rrsa</option>
            <option value="application-access-point">application-access-point</option>
            <option value="native-secret">native-secret</option>
            <option value="token">token</option>
          </select>
        </label>
      </div>
      <div class="foundation-operation-actions">
        <button class="secondary-button" type="button" data-secret-provider-save ${center.busy ? 'disabled' : ''}>Save Provider Metadata</button>
      </div>
      <div class="foundation-operation-grid">
        <label class="form-field">
          <span>Reference ID</span>
          <input data-secret-reference-field="secretRefId" autocomplete="off" value="secretref_release_oss" />
        </label>
        <label class="form-field">
          <span>Name</span>
          <input data-secret-reference-field="name" autocomplete="off" value="Release Center OSS" />
        </label>
        <label class="form-field">
          <span>Provider</span>
          <select data-secret-reference-field="providerId">${providerOptions}</select>
        </label>
        <label class="form-field wide-field">
          <span>Remote Ref</span>
          <input data-secret-reference-field="remoteRef" autocomplete="off" value="mx-launcher/prod/release/oss" />
        </label>
        <label class="form-field">
          <span>Product ID (optional)</span>
          <input data-secret-reference-field="productId" autocomplete="off" placeholder="mx-h2i" />
        </label>
        <label class="form-field">
          <span>App ID (optional)</span>
          <input data-secret-reference-field="appId" autocomplete="off" placeholder="luopan" />
        </label>
        <label class="form-field wide-field">
          <span>Consumers</span>
          <input data-secret-reference-field="consumerIds" autocomplete="off" value="release-center" placeholder="release-center, app-id" />
        </label>
        <label class="form-field compact-field">
          <span>Exposure</span>
          <select data-secret-reference-field="exposure">
            <option value="internal-only">internal-only</option>
            <option value="signed-url" selected>signed-url</option>
            <option value="temporary-sts">temporary-sts</option>
          </select>
        </label>
        <label class="form-field compact-field">
          <span>Rotation</span>
          <select data-secret-reference-field="rotationMode">
            <option value="provider-managed">provider-managed</option>
            <option value="manual">manual</option>
          </select>
        </label>
        <label class="form-field compact-field">
          <span>Version Stage</span>
          <input data-secret-reference-field="versionStage" autocomplete="off" value="ACSCurrent" />
        </label>
        <label class="form-field">
          <span>Target Namespace</span>
          <input data-secret-reference-field="targetNamespace" autocomplete="off" value="mx-internal-shadow" />
        </label>
        <label class="form-field">
          <span>Target Secret</span>
          <input data-secret-reference-field="targetSecretName" autocomplete="off" value="mx-release-oss" />
        </label>
      </div>
      <div class="foundation-operation-actions">
        <button class="primary-button" type="button" data-secret-reference-save ${center.busy ? 'disabled' : ''}>Save Secret Reference</button>
        ${center.feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(center.feedback.kind)}">${escapeHtml(center.feedback.message)}</span>` : ''}
      </div>
      <div class="foundation-list">
        <article>
          <strong>Release OSS runtime: ${runtimeReady ? 'ready' : 'blocked'}</strong>
          <span>${runtimeReady ? 'Required environment keys are injected into Release Center.' : `Missing ${asArray(runtime?.missingKeys).join(', ') || 'runtime binding evidence'}`}</span>
          <small>Secret values are never returned by this endpoint.</small>
        </article>
        ${references.map((reference) => `
          <article>
            <strong>${escapeHtml(reference.name)} · ${escapeHtml(reference.exposure)}</strong>
            <span>${escapeHtml(reference.providerId)} / ${escapeHtml(reference.remoteRef)}</span>
            <small>${escapeHtml(asArray(reference.consumerIds).join(', ') || 'no consumers')} → ${escapeHtml(reference.target?.namespace || '-')} / ${escapeHtml(reference.target?.secretName || '-')}</small>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function bindSecretCenterControls(root) {
  const providerSave = root.querySelector('[data-secret-provider-save]');
  if (providerSave) providerSave.addEventListener('click', () => void saveSecretProviderMetadata(root));
  const referenceSave = root.querySelector('[data-secret-reference-save]');
  if (referenceSave) referenceSave.addEventListener('click', () => void saveSecretReferenceMetadata(root));
}

async function saveSecretProviderMetadata(root) {
  const body = secretCenterFormBody(root, 'secret-provider');
  state.secretCenter.busy = true;
  state.secretCenter.feedback = { kind: 'info', message: 'Saving provider metadata…' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/config-center/secret-providers', {
      method: 'POST',
      body: {
        ...body,
        requestedBy: 'desktop-admin',
        requestId: `desktop-secret-provider-${Date.now()}`
      }
    });
    applySecretCenterPayload(await loadSecretCenter());
    state.secretCenter.feedback = {
      kind: 'success',
      message: `Saved ${payload.provider?.providerId || body.providerId}; no secret material was stored.`
    };
  } catch (error) {
    state.secretCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.secretCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function saveSecretReferenceMetadata(root) {
  const body = secretCenterFormBody(root, 'secret-reference');
  state.secretCenter.busy = true;
  state.secretCenter.feedback = { kind: 'info', message: 'Saving secret reference…' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/config-center/secret-references', {
      method: 'POST',
      body: {
        ...body,
        requestedBy: 'desktop-admin',
        requestId: `desktop-secret-reference-${Date.now()}`
      }
    });
    applySecretCenterPayload(await loadSecretCenter());
    state.secretCenter.feedback = {
      kind: 'success',
      message: `Saved ${payload.reference?.secretRefId || body.secretRefId}; consumers receive references only.`
    };
  } catch (error) {
    state.secretCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.secretCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

function secretCenterFormBody(root, prefix) {
  const fields = {};
  const datasetKey = prefix === 'secret-provider' ? 'secretProviderField' : 'secretReferenceField';
  for (const input of root.querySelectorAll(`[data-${prefix}-field]`)) {
    fields[input.dataset[datasetKey]] = blankToNull(input.value);
  }
  return fields;
}

function renderDomesticRuntimeConfigPanel() {
  const config = domesticRuntimeConfigForRender();
  const bootstrap = domesticRuntimeBootstrapParts(config);
  const feedback = state.domesticRuntime.feedback;
  const apply = state.domesticRuntime.applyResult;
  const siteIds = uniqueText([
    ...asArray(state.domesticRuntime.configs).map((item) => item.siteId),
    state.domesticRuntime.selectedSiteId,
    selectedDomesticSiteId(),
    'domestic-main'
  ]);
  const warnings = asArray(config.warnings);
  const isBusy = state.domesticRuntime.busy || state.domesticRuntime.applyBusy;
  const publicUrl = domesticRuntimePublicUrl({
    protocol: bootstrap.protocol,
    host: bootstrap.host,
    port: bootstrap.port
  });
  return `
    <section class="foundation-panel foundation-wide domestic-runtime-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Domestic Runtime Config</h4>
          <p>Internal 保存配置；Apply 会通过 Domestic SSH Profile 更新远端 .env 并重启 edge stack。</p>
        </div>
        <span>${escapeHtml(config.fingerprints?.configDigest || config.status || 'draft')}</span>
      </div>
      ${state.domesticRuntime.error ? `<div class="feedback error">${escapeHtml(state.domesticRuntime.error)}</div>` : ''}
      <div class="foundation-operation-grid domestic-runtime-grid">
        <label class="form-field">
          <span>Domestic Site</span>
          <select data-domestic-runtime-site data-domestic-runtime-field="siteId">
            ${siteIds.map((siteId) => `<option value="${escapeHtml(siteId)}" ${siteId === config.siteId ? 'selected' : ''}>${escapeHtml(siteId)}</option>`).join('')}
          </select>
        </label>
        <label class="form-field compact-field">
          <span>Status</span>
          <select data-domestic-runtime-field="status">
            <option value="active" ${config.status !== 'paused' ? 'selected' : ''}>active</option>
            <option value="paused" ${config.status === 'paused' ? 'selected' : ''}>paused</option>
          </select>
        </label>
        <label class="form-field compact-field">
          <span>Protocol</span>
          <select data-domestic-runtime-field="bootstrapProtocol">
            <option value="http" ${bootstrap.protocol !== 'https' ? 'selected' : ''}>http</option>
            <option value="https" ${bootstrap.protocol === 'https' ? 'selected' : ''}>https</option>
          </select>
        </label>
        <label class="form-field">
          <span>Bootstrap Host</span>
          <input data-domestic-runtime-field="bootstrapHost" autocomplete="off" value="${escapeHtml(bootstrap.host)}" placeholder="${MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST}" />
        </label>
        <label class="form-field compact-field">
          <span>Bootstrap Port</span>
          <input data-domestic-runtime-field="bootstrapPort" inputmode="numeric" type="number" min="1" max="65535" value="${escapeHtml(String(bootstrap.port))}" />
        </label>
        <label class="form-field">
          <span>Legacy / Diagnostic Edge Bind</span>
          <input data-domestic-runtime-field="edgeBind" autocomplete="off" value="${escapeHtml(config.edge?.bind || '127.0.0.1')}" />
        </label>
        <label class="form-field compact-field">
          <span>Legacy / Diagnostic Edge Port</span>
          <input data-domestic-runtime-field="edgePort" inputmode="numeric" type="number" min="1" max="65535" value="${escapeHtml(String(config.edge?.port || 18090))}" />
        </label>
        <label class="form-field wide-field">
          <span>Internal Base URL</span>
          <input data-domestic-runtime-field="internalBaseUrl" autocomplete="off" value="${escapeHtml(config.upstreams?.internalBaseUrl || 'http://10.88.88.88:18090')}" />
        </label>
        <label class="form-field wide-field">
          <span>Internal API Upstream</span>
          <input data-domestic-runtime-field="internalApiUpstream" autocomplete="off" value="${escapeHtml(config.upstreams?.internalApi || config.upstreams?.internalBaseUrl || 'http://10.88.88.88:18090')}" />
        </label>
        <label class="form-field wide-field">
          <span>H2I Upstream</span>
          <input data-domestic-runtime-field="internalH2iUpstream" autocomplete="off" value="${escapeHtml(config.upstreams?.internalH2i || config.upstreams?.internalBaseUrl || 'http://10.88.88.88:18090')}" />
        </label>
        <label class="form-field">
          <span>DNS Bind</span>
          <input data-domestic-runtime-field="dnsBind" autocomplete="off" value="${escapeHtml(config.dns?.bind || '10.88.0.1')}" />
        </label>
        <label class="form-field compact-field">
          <span>DNS Port</span>
          <input data-domestic-runtime-field="dnsPort" inputmode="numeric" type="number" min="1" max="65535" value="${escapeHtml(String(config.dns?.port || 53))}" />
        </label>
      </div>
      <div class="foundation-list domestic-runtime-summary">
        <article>
          <strong data-domestic-runtime-public-summary>${escapeHtml(publicUrl)}</strong>
          <span data-domestic-runtime-public-summary-label>${escapeHtml(domesticRuntimeBootstrapSummaryLabel(bootstrap))}</span>
          <small data-domestic-runtime-edge-summary>Legacy / diagnostic edge: ${escapeHtml(config.edge?.bind || '127.0.0.1')}:${escapeHtml(String(config.edge?.port || 18090))} -> ${escapeHtml(config.upstreams?.internalApi || '-')}</small>
        </article>
        <article>
          <strong>${escapeHtml(config.dns?.bind || '10.88.0.1')}:${escapeHtml(String(config.dns?.port || 53))}</strong>
          <span>Domestic DNS cache / split DNS edge</span>
          <small>Internal authority remains the source of truth.</small>
        </article>
      </div>
      ${warnings.length ? `<div class="profile-feedback" data-kind="warning">${warnings.map(escapeHtml).join(' / ')}</div>` : ''}
      <div class="foundation-operation-actions">
        <button class="secondary-button" type="button" data-domestic-runtime-save ${isBusy ? 'disabled' : ''}>${state.domesticRuntime.busy ? 'Saving' : 'Save Config'}</button>
        <button class="primary-button" type="button" data-domestic-runtime-apply ${isBusy ? 'disabled' : ''}>${state.domesticRuntime.applyBusy ? 'Applying' : 'Save & Apply'}</button>
        ${feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</span>` : ''}
      </div>
      ${apply ? renderDomesticRuntimeApplyResult(apply) : ''}
    </section>
  `;
}

function domesticRuntimeConfigForRender() {
  const selected = state.domesticRuntime.selectedSiteId || selectedDomesticSiteId() || 'domestic-main';
  return asArray(state.domesticRuntime.configs).find((config) => config?.siteId === selected)
    || asArray(state.domesticRuntime.configs)[0]
    || domesticRuntimeDefaultConfig(selected);
}

function domesticRuntimeDefaultConfig(siteId = 'domestic-main') {
  return {
    siteId,
    status: 'active',
    edge: {
      bind: '127.0.0.1',
      port: 18090,
      publicBaseUrl: `https://${MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST}`
    },
    upstreams: {
      internalBaseUrl: 'http://10.88.88.88:18090',
      internalApi: 'http://10.88.88.88:18090',
      internalH2i: 'http://10.88.88.88:18090'
    },
    dns: {
      bind: '10.88.0.1',
      port: 53
    },
    warnings: [],
    fingerprints: null
  };
}

function domesticRuntimeBootstrapParts(config) {
  const edge = config?.edge || {};
  try {
    const parsed = new URL(edge.publicBaseUrl);
    const protocol = parsed.protocol.replace(/:$/, '') === 'https' ? 'https' : 'http';
    const port = Number(parsed.port || (protocol === 'https' ? 443 : 80));
    return {
      protocol,
      host: parsed.hostname || MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST,
      port: Number.isFinite(port) ? port : (edge.port || 18090)
    };
  } catch {
    return {
      protocol: 'https',
      host: MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST,
      port: 443
    };
  }
}

function domesticRuntimePublicUrl(input) {
  const protocol = input.protocol === 'https' ? 'https' : 'http';
  const host = input.host || MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST;
  const port = positiveNumberOrNull(input.port) || (protocol === 'https' ? 443 : 80);
  const isDefault = (protocol === 'https' && port === 443) || (protocol === 'http' && port === 80);
  return `${protocol}://${host}${isDefault ? '' : `:${port}`}`;
}

function domesticRuntimeBootstrapSummaryLabel(input) {
  const protocol = input?.protocol === 'https' ? 'https' : 'http';
  const host = String(input?.host || '').trim().toLowerCase();
  const port = positiveNumberOrNull(input?.port) || (protocol === 'https' ? 443 : 80);
  if (protocol === 'https' && host === MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST && port === 443) {
    return 'Canonical HTTPS bootstrap (current form draft)';
  }
  return `Non-canonical bootstrap draft; expected https://${MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST}`;
}

function renderDomesticRuntimeApplyResult(apply) {
  const status = apply.status || apply.execution || 'unknown';
  const details = [
    ['site', apply.siteId || '-'],
    ['ssh', apply.sshProfileId || '-'],
    ['bootstrap', apply.publicBootstrapUrl || apply.config?.edge?.publicBaseUrl || '-'],
    ['remote', apply.remote?.status || apply.remote || '-']
  ];
  return `
    <div class="action-feedback" data-kind="${escapeHtml(status === 'passed' ? 'success' : status === 'blocked' ? 'warning' : 'error')}">
      <strong>${escapeHtml(status === 'passed' ? 'Domestic runtime applied' : `Domestic runtime ${status}`)}</strong>
      <div class="evidence-step-grid domestic-runtime-result-grid">
        ${details.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(formatSummaryValue(value))}</dd></div>`).join('')}
      </div>
      ${asArray(apply.blockedReasons).length ? `<pre>${escapeHtml(apply.blockedReasons.join('\n'))}</pre>` : ''}
    </div>
  `;
}

function bindDomesticRuntimeControls(root) {
  const siteSelect = root.querySelector('[data-domestic-runtime-site]');
  if (siteSelect) {
    siteSelect.addEventListener('change', () => {
      state.domesticRuntime.selectedSiteId = siteSelect.value || 'domestic-main';
      state.domesticRuntime.feedback = null;
      renderDomesticRuntimeContext(root);
    });
  }
  const save = root.querySelector('[data-domestic-runtime-save]');
  if (save) save.addEventListener('click', () => void saveDomesticRuntimeConfigFromAdmin({ apply: false, root }));
  const apply = root.querySelector('[data-domestic-runtime-apply]');
  if (apply) apply.addEventListener('click', () => void saveDomesticRuntimeConfigFromAdmin({ apply: true, root }));
  for (const field of root.querySelectorAll('[data-domestic-runtime-field]')) {
    if (field === siteSelect) continue;
    field.addEventListener(field.tagName === 'SELECT' ? 'change' : 'input', () => {
      refreshDomesticRuntimeDraftSummary(root);
    });
  }
}

function refreshDomesticRuntimeDraftSummary(root = foundationGrid) {
  const draft = domesticRuntimeFormPayload(root);
  const bootstrap = {
    protocol: draft.bootstrapProtocol,
    host: draft.bootstrapHost,
    port: draft.bootstrapPort
  };
  const publicSummary = root.querySelector('[data-domestic-runtime-public-summary]');
  const publicSummaryLabel = root.querySelector('[data-domestic-runtime-public-summary-label]');
  const edgeSummary = root.querySelector('[data-domestic-runtime-edge-summary]');
  if (publicSummary) publicSummary.textContent = domesticRuntimePublicUrl(bootstrap);
  if (publicSummaryLabel) publicSummaryLabel.textContent = domesticRuntimeBootstrapSummaryLabel(bootstrap);
  if (edgeSummary) {
    edgeSummary.textContent = `Legacy / diagnostic edge: ${draft.edgeBind || '127.0.0.1'}:${draft.edgePort || 18090} -> ${draft.internalApiUpstream}`;
  }
}

function domesticRuntimeFormPayload(root = foundationGrid) {
  const value = (field) => root.querySelector(`[data-domestic-runtime-field="${field}"]`)?.value?.trim() || '';
  const siteId = value('siteId') || state.domesticRuntime.selectedSiteId || selectedDomesticSiteId() || 'domestic-main';
  const bootstrapHost = value('bootstrapHost') || MX_DEFAULT_PUBLIC_BOOTSTRAP_HOST;
  return {
    siteId,
    status: value('status') === 'paused' ? 'paused' : 'active',
    edgeBind: value('edgeBind') || '127.0.0.1',
    edgePort: positiveNumberOrNull(value('edgePort')),
    bootstrapProtocol: value('bootstrapProtocol') === 'https' ? 'https' : 'http',
    bootstrapHost,
    bootstrapPort: positiveNumberOrNull(value('bootstrapPort')),
    internalBaseUrl: value('internalBaseUrl') || 'http://10.88.88.88:18090',
    internalApiUpstream: value('internalApiUpstream') || value('internalBaseUrl') || 'http://10.88.88.88:18090',
    internalH2iUpstream: value('internalH2iUpstream') || value('internalBaseUrl') || 'http://10.88.88.88:18090',
    dnsBind: value('dnsBind') || '10.88.0.1',
    dnsPort: positiveNumberOrNull(value('dnsPort')),
    requestedBy: 'desktop-admin',
    requestId: `desktop-domestic-runtime-${Date.now()}`
  };
}

async function saveDomesticRuntimeConfigFromAdmin(options = {}) {
  const shouldApply = options.apply === true;
  const root = options.root || foundationGrid;
  if (state.domesticRuntime.busy || state.domesticRuntime.applyBusy) return;
  const body = domesticRuntimeFormPayload(root);
  state.domesticRuntime.selectedSiteId = body.siteId;
  state.domesticRuntime.feedback = { kind: 'info', message: shouldApply ? 'Applying Domestic runtime config' : 'Saving Domestic runtime config' };
  state.domesticRuntime.applyResult = null;
  if (shouldApply) {
    state.domesticRuntime.applyBusy = true;
  } else {
    state.domesticRuntime.busy = true;
  }
  renderDomesticRuntimeContext(root);
  try {
    if (shouldApply) {
      const payload = await fetchJson('/internal/v1/admin/actions/execute', {
        method: 'POST',
        body: {
          actionId: 'site-slot.domestic-runtime-config.apply',
          path: `/internal/v1/config-center/domestic-runtime-configs/${encodeURIComponent(body.siteId)}/apply`,
          body: {
            ...body,
            planId: state.currentPipeline?.summary?.kind === 'domestic' ? state.currentPipeline.summary.planId : null,
            saveBeforeApply: true,
            confirmDomesticRuntimeApply: true,
            requestId: `desktop-domestic-runtime-apply-${Date.now()}`
          }
        }
      });
      const apply = payload.apply || null;
      state.domesticRuntime.applyResult = apply;
      if (apply?.config) upsertDomesticRuntimeConfig(apply.config);
      state.domesticRuntime.feedback = {
        kind: apply?.status === 'passed' ? 'success' : apply?.status === 'blocked' ? 'warning' : 'error',
        message: apply?.status === 'passed'
          ? `Applied ${apply.publicBootstrapUrl || apply.config?.edge?.publicBaseUrl || body.siteId}`
          : asArray(apply?.blockedReasons)[0] || `Domestic runtime ${apply?.status || 'apply failed'}`
      };
    } else {
      const payload = await fetchJson('/internal/v1/config-center/domestic-runtime-configs', {
        method: 'POST',
        body
      });
      if (payload.config) upsertDomesticRuntimeConfig(payload.config);
      state.domesticRuntime.feedback = {
        kind: 'success',
        message: `Saved ${payload.config?.edge?.publicBaseUrl || body.siteId}`
      };
    }
  } catch (error) {
    state.domesticRuntime.feedback = { kind: 'error', message: error.message };
  } finally {
    state.domesticRuntime.busy = false;
    state.domesticRuntime.applyBusy = false;
    renderDomesticRuntimeContext(root);
  }
}

function renderDomesticRuntimeContext(root) {
  if (root === siteWorkbench && state.adminSection === 'deployment' && state.deploymentKind === 'domestic') {
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
    return;
  }
  renderFoundationGrid(state.dashboard?.overview || {});
}

function upsertDomesticRuntimeConfig(config) {
  if (!config?.siteId) return;
  const next = asArray(state.domesticRuntime.configs).filter((item) => item?.siteId !== config.siteId);
  next.unshift(config);
  state.domesticRuntime.configs = next;
  state.domesticRuntime.selectedSiteId = config.siteId;
}

function renderLauncherProductNetworksPanel() {
  const rawProducts = asArray(state.launcherProducts);
  const hasMxH2iProduct = rawProducts.some((product) => product?.productId === MX_H2I_PRODUCT_ID);
  const products = rawProducts.filter((product) => !(hasMxH2iProduct && product?.productId === LAUNCHER_FOUNDATION_PRODUCT_ID));
  const error = state.launcherProductsError;
  const mxH2iProduct = products.find((product) => product.productId === MX_H2I_PRODUCT_ID) || null;
  const standalone = mxH2iProduct || products.find((product) => product.mode === 'standalone') || null;
  const embedProducts = products.filter((product) => product.mode === 'embed');
  const firstEmbedChannel = embedProducts[0] ? standaloneChannelProductForProduct(embedProducts[0]) : null;
  const rows = products.map((product) => [
    product.displayName || product.productId,
    product.mode,
    launcherProductDisplayName(standaloneChannelProductIdForProduct(product), standaloneChannelProductForProduct(product)),
    product.mode === 'standalone' ? product.serviceVip || '-' : product.networkScope || 'broker-session',
    product.mode === 'standalone'
      ? `employee ${formatLeaseRange(product.userLeaseStart, product.userLeaseEnd)} / Feishu ${formatLeaseRange(product.feishuLeaseStart, product.feishuLeaseEnd)} / guest ${formatLeaseRange(product.anonymousLeaseStart, product.anonymousLeaseEnd)}`
      : 'uses launcher standalone peer',
    product.updatePolicy || '-'
  ]);
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Product Registry</h4>
          <p>Launcher 是功能底座，standalone/embed 是 launcher 运行模式；MX-H2I 是 VPN 产品，使用 launcher standalone；embed 产品复用所选 launcher standalone 通道。</p>
        </div>
        <span>${escapeHtml(String(products.length || 0))} products</span>
      </div>
      ${error ? `<div class="feedback error">${escapeHtml(error)}</div>` : ''}
      <div class="foundation-kpi-grid">
        ${renderFoundationKpi('Launcher Foundation', 'standalone / embed', 'network, auth, release, policy')}
        ${renderFoundationKpi('MX-H2I VPN', formatLeaseRange(standalone?.userLeaseStart, standalone?.userLeaseEnd), standalone ? `${formatLeaseRange(standalone.feishuLeaseStart, standalone.feishuLeaseEnd)} Feishu / ${formatLeaseRange(standalone.anonymousLeaseStart, standalone.anonymousLeaseEnd)} anonymous` : 'launcher standalone 10.89')}
        ${renderFoundationKpi('Embed Dependency', firstEmbedChannel ? launcherProductDisplayName(firstEmbedChannel.productId, firstEmbedChannel) : 'MX-H2I', 'embed products reuse channel context')}
        ${renderFoundationKpi('Internal', '10.88.88.88', 'fixed control-plane peer')}
      </div>
      ${rows.length ? `
        <div class="foundation-table product-network-table">
          <article class="foundation-table-row is-header">
            <strong>Product</strong>
            <span>Launcher Mode</span>
            <span>Channel</span>
            <span>Network Scope</span>
            <span>Peer lease rule</span>
            <small>Foundation</small>
          </article>
          ${rows.map((row) => `
            <article class="foundation-table-row">
              <strong>${escapeHtml(row[0])}</strong>
              <span>${escapeHtml(row[1])}</span>
              <span>${escapeHtml(row[2])}</span>
              <span>${escapeHtml(row[3])}</span>
              <span>${escapeHtml(row[4])}</span>
              <small>${escapeHtml(row[5] === 'launcher-managed' ? 'launcher runtime' : row[5])}</small>
            </article>
          `).join('')}
        </div>
      ` : '<div class="empty-state">Product network registry is not loaded.</div>'}
    </section>
  `;
}

function renderOptionalAwxProviderPanel() {
  const providers = asArray(state.awxProviders);
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Optional AWX adapter</h4>
          <p>AWX 不再是 Oversea 部署的默认路径。这里保留 provider 配置、对象同步和 token 检查，用于接入已有 AWX 环境。</p>
        </div>
        <span>${escapeHtml(String(providers.length))} providers</span>
      </div>
      ${renderFoundationRows([
        ['Default Oversea flow', 'Remote SSH direct runner', 'recommended'],
        ['AWX flow', 'inventory / credential / job template sync', 'optional'],
        ['K8s presence', 'AWX shadow 可以继续在 k8s 中默认启动', 'demo / compatibility'],
        ['Gate policy', 'AWX credential/object/launch gates stay disabled unless explicitly enabled', 'controlled']
      ])}
    </section>
  `;
}

function internalModuleBlueprint(moduleId, overview) {
  const sites = overseaAuthoritySites();
  const evidenceCount = consoleEvidenceTotal(state.dashboard?.siteSlotPipelines || []);
  const blueprints = {
    dns: {
      badge: overview.dnsZoneSnapshots || 0,
      contracts: [
        ['Authority', 'Internal CoreDNS owns MX split DNS and whitelist matching.', 'Internal'],
        ['Fallback', 'missed domains fall back to system DNS / proxy / Clash policy.', 'Launcher Network'],
        ['H endpoint path', 'Domestic WG + H2I makes Internal DNS reachable before private subscription fetch.', 'Domestic gated']
      ],
      actions: [
        ['Zone snapshot', 'save current authority zones and whitelists before release'],
        ['Probe', 'synthetic query for Internal, Domestic, Oversea and public domains'],
        ['Evidence', 'store query trace and resolved route decision']
      ]
    },
    mihomo: {
      badge: state.overseaOverview?.mihomo?.subscriptions || overview.siteSlotPlans || 0,
      contracts: [
        ['Authority', 'Internal generates mihomo YAML and owns user subscription truth.', 'Internal'],
        ['Sites', sites.length ? sites.join(' / ') : 'no oversea sites loaded', 'site group'],
        ['Oversea role', 'Docker hysteria2 runtime plus health/evidence outlet, not subscription truth.', 'runtime only']
      ],
      actions: [
        ['Issue', 'bind user entitlement to account and site group'],
        ['Rotate', 'rotate password / fingerprint / YAML revision after revoke'],
        ['Deliver', 'H endpoint fetches via Domestic relay when Internal is not public']
      ]
    },
    release: {
      badge: overview.releaseManagementPlans || 0,
      contracts: [
        ['Launcher Runtime', 'platform critical updates can be forced and rolled back.', 'strict'],
        ['AppCenter apps', 'manual, skip, gray and app-scoped rollback.', 'flexible'],
        ['External systems', 'release policy is derived from permission manifest and E2E gate.', 'contract']
      ],
      actions: [
        ['Build artifact', 'version, notes, checksum, target audience'],
        ['Gate', 'E2E + synthetic + observability evidence'],
        ['Roll back', 'restore artifact and config snapshot']
      ]
    },
    'e2e-gate': {
      badge: overview.testRuns || 0,
      contracts: [
        ['Definition', 'E2E cases can become permission feature definitions.', 'test-as-contract'],
        ['Evidence', 'runner output, screenshots, config snapshots and probes are attached.', 'required'],
        ['Release binding', 'gray and rollback gates consume the same result.', 'Release Center']
      ],
      actions: [
        ['Run synthetic probe', 'H/D/I/O path plus user entitlement check'],
        ['Capture', 'stdout/stderr, screenshots, DNS/routing decision'],
        ['Promote', 'mark release or feature scope as passed']
      ]
    },
    observability: {
      badge: evidenceCount,
      contracts: [
        ['Trace', 'H/D/I/O hops share request id and subject id.', 'cross-plane'],
        ['Log', 'runner, worker, release and UI actions are queryable by evidence id.', 'audit'],
        ['Metric', 'health summaries and site runtime state feed topology.', 'topology']
      ],
      actions: [
        ['Correlate', 'subject -> entitlement -> action -> evidence'],
        ['Export', 'health/evidence outlet for topology and ops UI'],
        ['Gate', 'block release or rollback when evidence is missing']
      ]
    },
    'admin-runner': {
      badge: overview.siteSlotPlans || 0,
      contracts: [
        ['Admin', 'topology, Action Gates, approval and rollback share one action model.', 'operator UI'],
        ['Runner', 'Remote SSH worker handoff is default for Oversea/Domestic slots.', 'direct'],
        ['AWX', 'optional adapter; not required for Internal foundations.', 'optional']
      ],
      actions: [
        ['Plan', 'materialize slot plan and remote command set'],
        ['Run', 'preflight, apply, runner session, worker job'],
        ['Explain', 'Evidence Drawer explains steps, commands and stdout/stderr']
      ]
    },
    'sdk-gateway': {
      badge: overview.sdkGatewayRoutes || 0,
      contracts: [
        ['Route manifest', 'stable APIs for Launcher, AppCenter apps and external systems.', 'contract'],
        ['Auth', 'service account token introspection and allowed route list.', 'User Center'],
        ['Policy', 'RBAC scopes bind route, resource and release audience.', 'RBAC']
      ],
      actions: [
        ['Register route', 'declare input, scopes, evidence and tests'],
        ['Issue token', 'service account with minimal scopes'],
        ['Audit usage', 'usage record links to user/service account']
      ]
    }
  };
  return blueprints[moduleId] || {
    badge: '-',
    contracts: [['Planned', 'Module blueprint not loaded yet.', 'pending']],
    actions: [['Define', 'add module manifest, evidence and actions']]
  };
}

function renderInternalModulePanel(moduleId, overview) {
  if (moduleId === 'sdk-gateway') return renderSdkGatewayPanel(overview);
  const meta = internalSubsectionMeta[moduleId] || internalSubsectionMeta.overview;
  const blueprint = internalModuleBlueprint(moduleId, overview);
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>${escapeHtml(meta.title)} contract</h4>
          <p>${escapeHtml(meta.subtitle)}</p>
        </div>
        <span>${escapeHtml(String(blueprint.badge))}</span>
      </div>
      <div class="foundation-table module-contract-table">
        <article class="foundation-table-row is-header">
          <strong>Boundary</strong>
          <span>Definition</span>
          <small>Owner</small>
        </article>
        ${blueprint.contracts.map((row) => `
          <article class="foundation-table-row">
            <strong>${escapeHtml(row[0])}</strong>
            <span>${escapeHtml(row[1])}</span>
            <small>${escapeHtml(row[2])}</small>
          </article>
        `).join('')}
      </div>
    </section>
    <section class="foundation-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Expected actions</h4>
          <p>这些动作会逐步落到 Admin action model、Release Gate 和 Evidence History。</p>
        </div>
      </div>
      ${renderFoundationRows(blueprint.actions.map((row) => [row[0], row[1], moduleId]))}
    </section>
  `;
}

function renderSdkGatewayPanel(overview) {
  const manifest = state.sdkGateway.manifest;
  const routes = asArray(manifest?.routes);
  const selfPasswordRoute = routes.find((route) => route.routeId === 'sdk.users.password.self');
  const passwordRoute = routes.find((route) => route.routeId === 'sdk.users.password.update');
  const docs = manifest?.sdk || {};
  const error = state.sdkGateway.error;
  return `
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>External API surface</h4>
          <p>第三方系统从 route manifest 发现稳定 SDK 契约；User Center 内部表和运维路由不作为外部集成面。</p>
        </div>
        <span>${escapeHtml(String(routes.length || overview.sdkGatewayRoutes || 0))} routes</span>
      </div>
      <div class="sdk-gateway-actions">
        <a class="primary-button sdk-gateway-link" href="${escapeHtml(sdkGatewayDocumentUrl(docs.documentationUrl || '/docs/api/'))}" target="_blank" rel="noreferrer">Open API Docs</a>
        <a class="secondary-button sdk-gateway-link" href="${escapeHtml(sdkGatewayDocumentUrl(docs.openApiUrl || '/docs/api/openapi.json'))}" target="_blank" rel="noreferrer">OpenAPI JSON</a>
        <a class="secondary-button sdk-gateway-link" href="${escapeHtml(sdkGatewayDocumentUrl(docs.markdownUrl || '/docs/api/mx-launcher-api.md'))}" target="_blank" rel="noreferrer">Markdown</a>
      </div>
      ${error ? `<div class="feedback error">${escapeHtml(error)}</div>` : ''}
      ${selfPasswordRoute && passwordRoute ? `
        <div class="feedback success">
          Password APIs ready: self-service ${escapeHtml(selfPasswordRoute.path)} · trusted reset ${escapeHtml(passwordRoute.path)} · Bearer scope sdk.user.write / rbac.manage.
        </div>
      ` : '<div class="feedback warning">One or more password routes are not present in the current gateway manifest.</div>'}
    </section>
    <section class="foundation-panel foundation-wide">
      <div class="foundation-panel-head">
        <div>
          <h4>Route manifest</h4>
          <p>${escapeHtml(manifest ? `${manifest.gatewayId} / ${manifest.environment} / ${manifest.siteId}` : 'Gateway manifest is not loaded.')}</p>
        </div>
        <span>${escapeHtml(manifest?.sdk?.audience || 'mx-sdk')}</span>
      </div>
      <div class="foundation-table module-contract-table">
        <article class="foundation-table-row is-header">
          <strong>routeId</strong>
          <span>Path / capability</span>
          <small>Auth / owner</small>
        </article>
        ${routes.map((route) => `
          <article class="foundation-table-row">
            <strong>${escapeHtml(route.routeId || '-')}</strong>
            <span><code>${escapeHtml(route.path || '-')}</code><br><small>${escapeHtml(route.description || '')}</small></span>
            <small>${escapeHtml(route.authRequired === false ? 'public discovery' : `Bearer ${route.audience || 'mx-sdk'}`)} / ${escapeHtml(route.upstreamModule || '-')}</small>
          </article>
        `).join('') || '<div class="empty-state">No SDK Gateway routes loaded.</div>'}
      </div>
    </section>
  `;
}

function sdkGatewayDocumentUrl(path) {
  try {
    return new URL(String(path || '/docs/api/'), `${normalizedServerBase()}/`).href;
  } catch {
    return '#';
  }
}

function activeDnsPolicy() {
  return state.dnsCenter.policy
    || asArray(state.dnsCenter.policies).find((policy) => policy.enabled !== false)
    || null;
}

function dnsCenterFilters() {
  state.dnsCenter.filter = state.dnsCenter.filter || { search: '', status: 'all' };
  return state.dnsCenter.filter;
}

function dnsRouteById(routeId) {
  return asArray(state.dnsCenter.routes).find((route) => route.routeId === routeId) || null;
}

function filteredDnsRoutes() {
  const filter = dnsCenterFilters();
  const query = String(filter.search || '').trim().toLowerCase();
  const status = filter.status || 'all';
  return asArray(state.dnsCenter.routes)
    .filter((route) => {
      if (status === 'enabled' && route.enabled === false) return false;
      if (status === 'disabled' && route.enabled !== false) return false;
      if (!query) return true;
      return [
        route.routeId,
        route.host,
        route.dnsTarget,
        route.targetUrl,
        route.tlsMode,
        route.authRequired ? 'auth' : 'public'
      ].some((value) => String(value || '').toLowerCase().includes(query));
    });
}

function renderDnsCenterPanel() {
  const policy = activeDnsPolicy();
  const routes = filteredDnsRoutes();
  const filter = dnsCenterFilters();
  const allRoutes = asArray(state.dnsCenter.routes);
  const enabledRoutes = allRoutes.filter((route) => route.enabled !== false);
  const exactDomains = asArray(policy?.whitelist?.exactDomains);
  const suffixes = asArray(policy?.whitelist?.suffixes);
  const fallbackOrder = asArray(policy?.fallbackOrder);
  const feedback = state.dnsCenter.feedback;
  return `
    <section class="foundation-panel foundation-wide dns-command-panel">
      <div class="foundation-panel-head dns-command-head">
        <div>
          <span class="site-kind">DNS Control</span>
          <h4>Internal DNS configuration</h4>
          <p>业务域名在 DNS Routes 配置；DNS target 决定 CoreDNS 解析，upstream URL 决定 gateway 反代到哪个服务和端口。</p>
        </div>
        <div class="dns-head-actions">
          <div class="dns-segmented" role="group" aria-label="Gateway backend">
            ${renderGatewayBackendSegment('k8s', 'Caddy 80')}
            ${renderGatewayBackendSegment('host-nginx', 'Host nginx')}
          </div>
          <button class="secondary-button" type="button" data-dns-refresh ${state.dnsCenter.busy ? 'disabled' : ''}>${state.dnsCenter.busy ? 'Refreshing...' : 'Refresh'}</button>
          <button class="secondary-button" type="button" data-dns-zone-build ${state.dnsCenter.zoneBusy ? 'disabled' : ''}>${state.dnsCenter.zoneBusy ? 'Building...' : 'Build Zone'}</button>
          <button class="secondary-button" type="button" data-dns-coredns-sync ${state.dnsCenter.corednsBusy ? 'disabled' : ''}>${state.dnsCenter.corednsBusy ? 'Rendering...' : 'Dry-run CoreDNS'}</button>
          <button class="secondary-button" type="button" data-dns-coredns-apply ${state.dnsCenter.corednsApplyBusy ? 'disabled' : ''}>${state.dnsCenter.corednsApplyBusy ? 'Applying...' : 'Apply CoreDNS'}</button>
          <button class="secondary-button" type="button" data-dns-gateway-sync ${state.dnsCenter.gatewayBusy ? 'disabled' : ''}>${state.dnsCenter.gatewayBusy ? 'Rendering...' : 'Dry-run Gateway'}</button>
          <button class="secondary-button" type="button" data-dns-gateway-apply ${state.dnsCenter.gatewayApplyBusy ? 'disabled' : ''}>${state.dnsCenter.gatewayApplyBusy ? 'Applying...' : 'Apply Gateway'}</button>
          <button class="primary-button" type="button" data-dns-new>New Route</button>
        </div>
      </div>
      ${state.dnsCenter.policyError ? `<div class="feedback error">${escapeHtml(state.dnsCenter.policyError)}</div>` : ''}
      ${state.dnsCenter.routesError ? `<div class="feedback error">${escapeHtml(state.dnsCenter.routesError)}</div>` : ''}
      ${state.dnsCenter.gatewayRuntimeError ? `<div class="feedback error">${escapeHtml(state.dnsCenter.gatewayRuntimeError)}</div>` : ''}
      ${feedback ? `<div class="feedback ${escapeHtml(feedback.kind || 'info')}">${escapeHtml(feedback.message || '')}</div>` : ''}
      <div class="dns-metric-grid">
        ${renderDnsMetric('Internal DNS', MX_INTERNAL_DNS_IP, 'CoreDNS authority / split DNS')}
        ${renderDnsMetric('Domestic relay', MX_DOMESTIC_RELAY_IP, 'H2I bootstrap fallback path')}
        ${renderDnsMetric('Launcher edge', MX_LOCAL_EDGE_DNS, 'PAC + DNS + proxy first hop')}
        ${renderDnsMetric('Routes enabled', `${enabledRoutes.length}/${allRoutes.length}`, 'business domains')}
      </div>
    </section>

    <section class="foundation-panel foundation-wide dns-route-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>DNS Routes</h4>
          <p>这里把业务域名先解析到 Internal gateway，再按 Host 反代到每条 route 自己的 upstream 服务。</p>
        </div>
        <span>${escapeHtml(String(routes.length))} shown / ${escapeHtml(String(allRoutes.length))} total</span>
      </div>
      <div class="dns-toolbar">
        <input data-dns-filter="search" value="${escapeHtml(filter.search || '')}" placeholder="Search domain or target..." autocomplete="off" />
        <div class="dns-segmented" role="group" aria-label="DNS route status">
          ${renderDnsStatusFilterButton('all', 'All', filter.status)}
          ${renderDnsStatusFilterButton('enabled', 'Enabled', filter.status)}
          ${renderDnsStatusFilterButton('disabled', 'Disabled', filter.status)}
        </div>
      </div>
      <div class="app-table dns-route-table" role="table" aria-label="Internal DNS routes">
        <div class="app-table-row is-header dns-route-row" role="row">
          <span>Domain</span>
          <span>DNS Target</span>
          <span>Upstream</span>
          <span>Gateway</span>
          <span>Status</span>
          <span>Updated</span>
          <span>Actions</span>
        </div>
        ${routes.map(renderDnsRouteRow).join('') || '<div class="empty-state dns-empty">No DNS routes match the current filters.</div>'}
      </div>
    </section>

    <section class="foundation-panel dns-policy-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Where to configure DNS</h4>
          <p>Internal 是 DNS 真相；launcher standalone 只负责把本机域名流量优先送到 PAC/DNS edge。</p>
        </div>
      </div>
      ${renderFoundationRows([
        ['Business domains', '在 DNS Routes 新增或编辑；DNS target 不带端口，upstream URL 可带每个服务自己的端口。', 'editable'],
        ['Split DNS whitelist', `${exactDomains.length} exact / ${suffixes.length} suffix，由 policy 管理。`, policy?.enabled === false ? 'disabled' : 'effective'],
        ['CoreDNS authority', `${policy?.internal?.serviceDns || 'mx-internal-coredns.mx-dns.svc.cluster.local'} via ${MX_INTERNAL_DNS_IP}`, 'Internal'],
        ['Internal gateway', `${MX_INTERNAL_DNS_IP}:80 routes Host -> upstream URL`, 'standard ingress'],
        ['Fallback order', fallbackOrder.length ? fallbackOrder.join(' -> ') : 'system-dns -> system-proxy -> direct', policy?.proxyHints?.allowSystemProxyFallback === false ? 'locked' : 'Clash compatible']
      ])}
      <div class="dns-chip-group" aria-label="DNS whitelist preview">
        ${renderDnsChipList(exactDomains.concat(suffixes.map((suffix) => `*.${suffix}`)).slice(0, 8), 'No whitelist entries loaded yet.')}
      </div>
    </section>

    <section class="foundation-panel dns-tool-panel">
      <div class="foundation-panel-head">
        <div>
          <h4>Probe & config</h4>
          <p>先 evaluate 域名决策，再 dry-run CoreDNS 和 Internal gateway，确认解析与反代入口分层生效。</p>
        </div>
      </div>
      <form class="dns-evaluate-form" data-dns-evaluate-form>
        <label class="form-field">
          <span>Domain probe</span>
          <input data-dns-evaluate-domain value="${escapeHtml(state.dnsCenter.evaluateDomain || '')}" placeholder="gateway.internal.mx" autocomplete="off" />
        </label>
        <button class="secondary-button" type="submit" ${state.dnsCenter.evalBusy ? 'disabled' : ''}>${state.dnsCenter.evalBusy ? 'Evaluating...' : 'Evaluate'}</button>
      </form>
      ${renderDnsDecisionResult(state.dnsCenter.evaluateResult)}
      ${renderDnsZoneResult(state.dnsCenter.zoneSnapshot, state.dnsCenter.corednsResult, state.dnsCenter.gatewayResult)}
    </section>
  `;
}

function renderGatewayBackendSegment(value, label) {
  const active = (state.dnsCenter.gatewayBackend || 'k8s') === value;
  return `<button class="dns-segment ${active ? 'is-active' : ''}" type="button" data-dns-gateway-backend="${escapeHtml(value)}" aria-pressed="${active ? 'true' : 'false'}" ${state.dnsCenter.gatewayConfigBusy ? 'disabled' : ''}>${escapeHtml(label)}</button>`;
}

function renderDnsMetric(label, value, hint) {
  return `
    <article class="dns-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value || '-'))}</strong>
      <small>${escapeHtml(hint)}</small>
    </article>
  `;
}

function renderDnsStatusFilterButton(value, label, selected) {
  const active = (selected || 'all') === value;
  return `
    <button class="dns-segment ${active ? 'is-active' : ''}" type="button" data-dns-status="${escapeHtml(value)}" aria-pressed="${active ? 'true' : 'false'}">
      ${escapeHtml(label)}
    </button>
  `;
}

function renderDnsChipList(values, emptyLabel) {
  const chips = asArray(values).filter(Boolean);
  if (!chips.length) return `<span class="dns-chip is-muted">${escapeHtml(emptyLabel)}</span>`;
  return chips.map((value) => `<span class="dns-chip">${escapeHtml(value)}</span>`).join('');
}

function renderDnsRouteRow(route) {
  const enabled = route.enabled !== false;
  return `
    <article class="app-table-row dns-route-row ${route.routeId === state.dnsCenter.drawer?.routeId ? 'is-selected' : ''}" role="row" tabindex="0" data-dns-route-select="${escapeHtml(route.routeId)}">
      <span>
        <strong>${escapeHtml(route.host || route.routeId)}</strong>
        <small>${escapeHtml(route.routeId || 'auto route')}</small>
      </span>
      <span>
        <b>${escapeHtml(route.dnsTarget || MX_INTERNAL_DNS_IP)}</b>
        <small>CoreDNS record</small>
      </span>
      <span>
        <b>${escapeHtml(shortUrlLabel(route.targetUrl || '-'))}</b>
        <small>${escapeHtml(route.targetUrl || '-')}</small>
      </span>
      <span>
        <b>${escapeHtml(route.tlsMode || 'internal')}</b>
        <small>${route.authRequired === false ? 'public gateway' : 'auth required'}</small>
      </span>
      <span><mark data-kind="${enabled ? 'system' : 'muted'}">${enabled ? 'enabled' : 'disabled'}</mark></span>
      <span>${escapeHtml(formatTime(route.updatedAt || route.createdAt))}</span>
      <span class="app-table-actions">
        <button class="secondary-button" type="button" data-dns-route-edit="${escapeHtml(route.routeId)}">Edit</button>
        <button class="secondary-button" type="button" data-dns-route-delete="${escapeHtml(route.routeId)}">Delete</button>
      </span>
    </article>
  `;
}

function shortUrlLabel(value) {
  try {
    const url = new URL(value);
    return `${url.hostname}${url.port ? `:${url.port}` : ''}`;
  } catch {
    return String(value || '-');
  }
}

function renderDnsDecisionResult(decision) {
  if (!decision) {
    return `
      <div class="dns-result is-empty">
        <strong>Decision preview</strong>
        <span>输入域名后会显示 internal-dns 或 fallback、resolver、命中的 reverse proxy route。</span>
      </div>
    `;
  }
  return `
    <div class="dns-result">
      <strong>${escapeHtml(decision.normalizedDomain || decision.domain || 'domain')}</strong>
      <div class="dns-result-grid">
        <span><b>${escapeHtml(decision.route || '-')}</b><small>route</small></span>
        <span><b>${escapeHtml(decision.resolver || '-')}</b><small>resolver</small></span>
        <span><b>${decision.matched ? 'matched' : 'fallback'}</b><small>policy</small></span>
      </div>
      <p>${escapeHtml(decision.reason || 'No reason returned.')}</p>
    </div>
  `;
}

function renderDnsZoneResult(snapshot, corednsResult, gatewayResult) {
  const records = asArray(snapshot?.records);
  const result = corednsResult || null;
  const gateway = gatewayResult || null;
  return `
    <div class="dns-zone-summary">
      <div>
        <span>Zone snapshot</span>
        <strong>${escapeHtml(snapshot?.snapshotId || 'not built')}</strong>
        <small>${records.length ? `${records.length} records / ${asArray(snapshot?.zoneNames).join(', ') || 'zones'}` : 'Build Zone will render records from policy and routes.'}</small>
      </div>
      <div>
        <span>CoreDNS sync</span>
        <strong>${escapeHtml(result?.status || 'not rendered')}</strong>
        <small>${result ? `${result.namespace || 'mx-dns'}/${result.configMapName || 'coredns'} / ${result.mode || 'dry-run'}` : 'Dry-run or apply result appears here.'}</small>
      </div>
      <div>
        <span>Gateway sync</span>
        <strong>${escapeHtml(gateway?.status || 'not rendered')}</strong>
        <small>${gateway ? `${gateway.namespace || 'mx-internal-shadow'}/${gateway.configMapName || 'mx-internal-gateway-caddy'} / ${gateway.routeCount || 0} routes` : 'Dry-run or apply Internal gateway result appears here.'}</small>
      </div>
    </div>
  `;
}

function bindDnsCenterControls(root) {
  if (state.adminSubsection !== 'dns') return;
  const search = root.querySelector('[data-dns-filter="search"]');
  if (search) {
    search.addEventListener('input', () => {
      const cursor = search.selectionStart;
      dnsCenterFilters().search = search.value;
      renderFoundationGrid(state.dashboard?.overview || {});
      requestAnimationFrame(() => {
        const nextSearch = foundationGrid.querySelector('[data-dns-filter="search"]');
        nextSearch?.focus?.();
        if (typeof cursor === 'number') nextSearch?.setSelectionRange?.(cursor, cursor);
      });
    });
  }
  for (const button of root.querySelectorAll('[data-dns-status]')) {
    button.addEventListener('click', () => {
      dnsCenterFilters().status = button.dataset.dnsStatus || 'all';
      renderFoundationGrid(state.dashboard?.overview || {});
    });
  }
  const refresh = root.querySelector('[data-dns-refresh]');
  if (refresh) refresh.addEventListener('click', () => void refreshDnsCenterFromAdmin());
  const create = root.querySelector('[data-dns-new]');
  if (create) create.addEventListener('click', () => openDnsRouteEditorDrawer('create'));
  const build = root.querySelector('[data-dns-zone-build]');
  if (build) build.addEventListener('click', () => void buildDnsZoneSnapshotFromAdmin());
  const sync = root.querySelector('[data-dns-coredns-sync]');
  if (sync) sync.addEventListener('click', () => void syncCoreDnsConfigMapFromAdmin());
  const apply = root.querySelector('[data-dns-coredns-apply]');
  if (apply) apply.addEventListener('click', () => void applyCoreDnsConfigMapFromAdmin());
  const gatewaySync = root.querySelector('[data-dns-gateway-sync]');
  if (gatewaySync) gatewaySync.addEventListener('click', () => void syncGatewayConfigMapFromAdmin());
  const gatewayApply = root.querySelector('[data-dns-gateway-apply]');
  if (gatewayApply) gatewayApply.addEventListener('click', () => void applyGatewayConfigMapFromAdmin());
  for (const button of root.querySelectorAll('[data-dns-gateway-backend]')) {
    button.addEventListener('click', () => {
      const backend = button.dataset.dnsGatewayBackend;
      void saveGatewayRuntimeConfigFromAdmin(backend === 'host-nginx' ? 'host-nginx' : 'k8s');
    });
  }
  const evaluateForm = root.querySelector('[data-dns-evaluate-form]');
  if (evaluateForm) {
    evaluateForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const domain = root.querySelector('[data-dns-evaluate-domain]')?.value || '';
      void evaluateDnsQueryFromAdmin(domain);
    });
  }
  const evaluateDomain = root.querySelector('[data-dns-evaluate-domain]');
  if (evaluateDomain) {
    evaluateDomain.addEventListener('input', () => {
      state.dnsCenter.evaluateDomain = evaluateDomain.value;
    });
  }
  for (const row of root.querySelectorAll('[data-dns-route-select]')) {
    row.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      openDnsRouteEditorDrawer('edit', row.dataset.dnsRouteSelect);
    });
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openDnsRouteEditorDrawer('edit', row.dataset.dnsRouteSelect);
    });
  }
  for (const button of root.querySelectorAll('[data-dns-route-edit]')) {
    button.addEventListener('click', () => openDnsRouteEditorDrawer('edit', button.dataset.dnsRouteEdit));
  }
  for (const button of root.querySelectorAll('[data-dns-route-delete]')) {
    button.addEventListener('click', () => void deleteDnsRouteFromAdmin(button.dataset.dnsRouteDelete));
  }
}

async function refreshDnsCenterFromAdmin() {
  if (state.dnsCenter.busy) return;
  state.dnsCenter.busy = true;
  state.dnsCenter.feedback = { kind: 'info', message: 'Refreshing DNS policy and routes' };
  renderFoundationGrid(state.dashboard?.overview || {});
  const [policyPayload, routesPayload, gatewayRuntimePayload] = await Promise.all([
    loadDnsPolicyCenter(),
    loadDnsReverseProxyRoutes(),
    loadGatewayRuntimeConfig()
  ]);
  state.dnsCenter.policy = policyPayload.policy || null;
  state.dnsCenter.policies = asArray(policyPayload.policies);
  state.dnsCenter.policyError = policyPayload.error || null;
  state.dnsCenter.routes = asArray(routesPayload.routes);
  state.dnsCenter.routesError = routesPayload.error || null;
  applyGatewayRuntimeConfig(gatewayRuntimePayload.config);
  state.dnsCenter.gatewayRuntimeError = gatewayRuntimePayload.error || null;
  state.dnsCenter.busy = false;
  state.dnsCenter.feedback = policyPayload.error || routesPayload.error || gatewayRuntimePayload.error
    ? { kind: 'error', message: policyPayload.error || routesPayload.error || gatewayRuntimePayload.error }
    : { kind: 'success', message: 'DNS policy and routes refreshed' };
  renderFoundationGrid(state.dashboard?.overview || {});
}

async function saveGatewayRuntimeConfigFromAdmin(backend) {
  if (state.dnsCenter.gatewayConfigBusy) return;
  const nextBackend = backend === 'host-nginx' ? 'host-nginx' : 'k8s';
  const previousBackend = state.dnsCenter.gatewayBackend || 'k8s';
  state.dnsCenter.gatewayBackend = nextBackend;
  state.dnsCenter.gatewayConfigBusy = true;
  state.dnsCenter.feedback = {
    kind: 'info',
    message: `Saving gateway backend: ${nextBackend === 'host-nginx' ? 'Host nginx' : 'Caddy 80'}`
  };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/config-center/gateway-runtime-config', {
      method: 'POST',
      body: {
        backend: nextBackend,
        requestedBy: 'admin-ui',
        requestId: 'desktop-admin-gateway-runtime-config'
      }
    });
    applyGatewayRuntimeConfig(payload.config);
    state.dnsCenter.gatewayRuntimeError = null;
    state.dnsCenter.feedback = {
      kind: 'success',
      message: `Gateway backend saved: ${(state.dnsCenter.gatewayBackend || 'k8s') === 'host-nginx' ? 'Host nginx' : 'Caddy 80'}`
    };
  } catch (error) {
    state.dnsCenter.gatewayBackend = previousBackend;
    state.dnsCenter.gatewayRuntimeError = error.message;
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.gatewayConfigBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

function dnsRouteEditorDraft() {
  if (!state.dnsCenter.drawer) return null;
  if (!state.dnsCenter.drawer.draft) {
    state.dnsCenter.drawer.draft = createDnsRouteEditorDraft(state.dnsCenter.drawer.mode, state.dnsCenter.drawer.routeId);
  }
  return state.dnsCenter.drawer.draft;
}

function createDnsRouteEditorDraft(mode = 'create', routeId = '') {
  const editing = mode === 'edit';
  const route = editing ? dnsRouteById(routeId) : null;
  return {
    routeId: route?.routeId || '',
    host: route?.host || '',
    dnsTarget: route?.dnsTarget || MX_INTERNAL_DNS_IP,
    targetUrl: route?.targetUrl || '',
    enabled: route?.enabled === false ? false : true,
    tlsMode: route?.tlsMode || 'internal',
    authRequired: route?.authRequired === false ? false : true
  };
}

function openDnsRouteEditorDrawer(mode = 'create', routeId = '') {
  state.appCatalogEditor = null;
  state.dnsCenter.drawer = {
    mode,
    routeId,
    draft: createDnsRouteEditorDraft(mode, routeId)
  };
  state.dnsCenter.feedback = null;
  renderFoundationGrid(state.dashboard?.overview || {});
  requestAnimationFrame(() => {
    const firstField = appEditorDrawer?.querySelector('[data-dns-route-field="host"]:not([readonly]), [data-dns-route-field="dnsTarget"], [data-dns-route-field="targetUrl"]');
    firstField?.focus?.();
  });
}

function closeDnsRouteEditorDrawer() {
  state.dnsCenter.drawer = null;
  state.dnsCenter.busy = false;
  if (appEditorBackdrop) appEditorBackdrop.hidden = true;
  if (appEditorDrawer) {
    appEditorDrawer.hidden = true;
    appEditorDrawer.innerHTML = '';
  }
}

function renderDnsRouteEditorDrawer() {
  if (!appEditorBackdrop || !appEditorDrawer) return;
  const draft = dnsRouteEditorDraft();
  if (!draft) {
    if (!state.appCatalogEditor) {
      appEditorBackdrop.hidden = true;
      appEditorDrawer.hidden = true;
      appEditorDrawer.innerHTML = '';
    }
    return;
  }
  const creating = state.dnsCenter.drawer?.mode !== 'edit';
  const title = creating ? 'New DNS Route' : `Edit ${draft.host || draft.routeId}`;
  appEditorBackdrop.hidden = false;
  appEditorDrawer.hidden = false;
  appEditorDrawer.innerHTML = `
    <form class="app-editor-form" data-dns-route-editor>
      <header class="app-drawer-header">
        <div>
          <span class="site-kind">DNS Route</span>
          <h2>${escapeHtml(title)}</h2>
          <p>DNS target feeds CoreDNS; optional upstream URL feeds gateway reverse proxy decisions.</p>
        </div>
        <button class="icon-button app-drawer-close" type="button" data-dns-route-close aria-label="Close DNS route editor">×</button>
      </header>
      <div class="app-drawer-scroll">
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>01</span>
            <strong>Record identity</strong>
          </div>
          <div class="app-editor-grid">
            <label class="app-form-field">
              <span>Route ID</span>
              <input data-dns-route-field="routeId" value="${escapeHtml(draft.routeId || '')}" ${creating ? '' : 'readonly'} placeholder="auto from host" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>Domain</span>
              <input data-dns-route-field="host" value="${escapeHtml(draft.host || '')}" placeholder="night-all.mxinfo-inc.cn" autocomplete="off" />
            </label>
            <label class="app-form-field">
              <span>DNS Target</span>
              <input data-dns-route-field="dnsTarget" value="${escapeHtml(draft.dnsTarget || '')}" placeholder="${MX_INTERNAL_DNS_IP}" autocomplete="off" />
            </label>
            <label class="app-form-field app-form-wide">
              <span>Upstream URL optional</span>
              <input data-dns-route-field="targetUrl" value="${escapeHtml(draft.targetUrl || '')}" placeholder="http://${MX_INTERNAL_DNS_IP}:service-port" autocomplete="off" />
            </label>
          </div>
        </section>
        <section class="app-drawer-section">
          <div class="app-section-title">
            <span>02</span>
            <strong>Gateway policy</strong>
          </div>
          <div class="app-mode-selector dns-tls-selector" role="radiogroup" aria-label="TLS mode">
            ${renderDnsTlsModeChoice('internal', draft.tlsMode, 'internal', 'Internal edge certificate / default gateway mode.')}
            ${renderDnsTlsModeChoice('passthrough', draft.tlsMode, 'passthrough', 'Forward TLS through to the target service.')}
            ${renderDnsTlsModeChoice('edge-terminated', draft.tlsMode, 'edge terminated', 'Terminate at gateway and forward internally.')}
          </div>
          <div class="app-editor-grid">
            <label class="app-check-row">
              <input data-dns-route-field="enabled" type="checkbox" ${draft.enabled === false ? '' : 'checked'} />
              <span aria-hidden="true"></span>
              <strong>Enabled in zone snapshot</strong>
            </label>
            <label class="app-check-row">
              <input data-dns-route-field="authRequired" type="checkbox" ${draft.authRequired === false ? '' : 'checked'} />
              <span aria-hidden="true"></span>
              <strong>Gateway auth required</strong>
            </label>
          </div>
        </section>
        ${state.dnsCenter.feedback ? `<div class="feedback ${escapeHtml(state.dnsCenter.feedback.kind || 'info')}">${escapeHtml(state.dnsCenter.feedback.message || '')}</div>` : ''}
      </div>
      <footer class="app-drawer-actions">
        <button class="secondary-button" type="button" data-dns-route-cancel>Cancel</button>
        <button class="primary-button" type="submit" ${state.dnsCenter.busy ? 'disabled' : ''}>${state.dnsCenter.busy ? 'Saving...' : 'Save Route'}</button>
      </footer>
    </form>
  `;
  bindDnsRouteEditorControls();
}

function renderDnsTlsModeChoice(value, selected, title, detail) {
  const active = value === selected;
  return `
    <label class="app-mode-choice ${active ? 'is-selected' : ''}">
      <input data-dns-route-field="tlsMode" type="radio" name="dnsTlsMode" value="${escapeHtml(value)}" ${active ? 'checked' : ''} />
      <span aria-hidden="true"></span>
      <strong>${escapeHtml(title)}</strong>
      <small>${escapeHtml(detail)}</small>
    </label>
  `;
}

function bindDnsRouteEditorControls() {
  if (!appEditorDrawer || appEditorDrawer.hidden) return;
  const form = appEditorDrawer.querySelector('[data-dns-route-editor]');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void saveDnsRouteFromEditor(form);
  });
  for (const close of appEditorDrawer.querySelectorAll('[data-dns-route-close], [data-dns-route-cancel]')) {
    close.addEventListener('click', () => closeDnsRouteEditorDrawer());
  }
  for (const control of appEditorDrawer.querySelectorAll('[data-dns-route-field]')) {
    control.addEventListener('input', () => {
      state.dnsCenter.drawer.draft = dnsRouteEditorDraftFromForm(form);
      state.dnsCenter.feedback = null;
    });
    control.addEventListener('change', () => {
      state.dnsCenter.drawer.draft = dnsRouteEditorDraftFromForm(form);
      state.dnsCenter.feedback = null;
      if (control.dataset.dnsRouteField === 'tlsMode') renderDnsRouteEditorDrawer();
    });
  }
}

function dnsRouteEditorDraftFromForm(root) {
  const current = dnsRouteEditorDraft() || {};
  return {
    ...current,
    routeId: dnsRouteEditorValue(root, 'routeId') || current.routeId || '',
    host: dnsRouteEditorValue(root, 'host') || '',
    dnsTarget: dnsRouteEditorValue(root, 'dnsTarget') || MX_INTERNAL_DNS_IP,
    targetUrl: dnsRouteEditorValue(root, 'targetUrl') || '',
    enabled: dnsRouteEditorValue(root, 'enabled') !== false,
    tlsMode: dnsRouteEditorValue(root, 'tlsMode') || 'internal',
    authRequired: dnsRouteEditorValue(root, 'authRequired') !== false
  };
}

function dnsRouteEditorValue(root, field) {
  const element = root.querySelector(`[data-dns-route-field="${field}"]`);
  if (!element) return '';
  if (element.type === 'checkbox') return element.checked;
  if (element.type === 'radio') {
    return root.querySelector(`[data-dns-route-field="${field}"]:checked`)?.value || '';
  }
  return element.value;
}

async function saveDnsRouteFromEditor(root) {
  if (state.dnsCenter.busy) return;
  const draft = dnsRouteEditorDraftFromForm(root);
  state.dnsCenter.busy = true;
  state.dnsCenter.feedback = { kind: 'info', message: 'Saving DNS route' };
  if (state.dnsCenter.drawer) state.dnsCenter.drawer.draft = draft;
  renderDnsRouteEditorDrawer();
  try {
    const editing = state.dnsCenter.drawer?.mode === 'edit';
    const routeId = state.dnsCenter.drawer?.routeId || draft.routeId;
    const payload = await fetchJson(editing && routeId
      ? `/internal/v1/dns/reverse-proxy/routes/${encodeURIComponent(routeId)}`
      : '/internal/v1/dns/reverse-proxy/routes', {
      method: 'POST',
      body: {
        routeId: blankToNull(draft.routeId),
        host: draft.host,
        dnsTarget: draft.dnsTarget,
        targetUrl: blankToNull(draft.targetUrl),
        enabled: draft.enabled,
        tlsMode: draft.tlsMode,
        authRequired: draft.authRequired,
        requestedBy: 'admin-ui'
      }
    });
    await refreshDnsRoutesFromAdmin();
    state.dnsCenter.drawer = {
      mode: 'edit',
      routeId: payload.route?.routeId || routeId,
      draft: createDnsRouteEditorDraft('edit', payload.route?.routeId || routeId)
    };
    state.dnsCenter.feedback = { kind: 'success', message: `Saved ${payload.route?.host || draft.host}` };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.busy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function deleteDnsRouteFromAdmin(routeId) {
  const route = dnsRouteById(routeId);
  if (!route) return;
  if (!window.confirm(`Delete DNS route ${route.host || route.routeId}?`)) return;
  state.dnsCenter.feedback = { kind: 'info', message: `Deleting ${route.host || route.routeId}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    await fetchJson(`/internal/v1/dns/reverse-proxy/routes/${encodeURIComponent(route.routeId)}`, { method: 'DELETE' });
    if (state.dnsCenter.drawer?.routeId === route.routeId) closeDnsRouteEditorDrawer();
    await refreshDnsRoutesFromAdmin();
    state.dnsCenter.feedback = { kind: 'success', message: `Deleted ${route.host || route.routeId}` };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  }
  renderFoundationGrid(state.dashboard?.overview || {});
}

async function refreshDnsRoutesFromAdmin() {
  const payload = await loadDnsReverseProxyRoutes();
  state.dnsCenter.routes = asArray(payload.routes);
  state.dnsCenter.routesError = payload.error || null;
}

async function buildDnsZoneSnapshotFromAdmin() {
  if (state.dnsCenter.zoneBusy) return;
  state.dnsCenter.zoneBusy = true;
  state.dnsCenter.feedback = { kind: 'info', message: 'Building DNS zone snapshot' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/dns/zones/build', {
      method: 'POST',
      body: { appId: 'sdk-gateway', requestId: 'desktop-admin-dns-zone' }
    });
    const snapshot = payload.snapshot || {};
    state.dnsCenter.zoneSnapshot = snapshot;
    state.dnsCenter.feedback = {
      kind: 'success',
      message: `Zone ${snapshot.snapshotId || ''} built with ${asArray(snapshot.records).length} records`
    };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.zoneBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function syncCoreDnsConfigMapFromAdmin() {
  if (state.dnsCenter.corednsBusy) return;
  state.dnsCenter.corednsBusy = true;
  state.dnsCenter.feedback = { kind: 'info', message: 'Rendering CoreDNS ConfigMap dry-run' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/dns/coredns/configmap/sync', {
      method: 'POST',
      body: {
        appId: 'sdk-gateway',
        mode: 'dry-run',
        requestId: 'desktop-admin-coredns-sync'
      }
    });
    const result = payload.result || {};
    state.dnsCenter.corednsResult = result;
    state.dnsCenter.feedback = {
      kind: 'success',
      message: `CoreDNS ${result.namespace || 'mx-dns'}/${result.configMapName || 'coredns'} ${result.status || 'rendered'}`
    };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.corednsBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function applyCoreDnsConfigMapFromAdmin() {
  if (state.dnsCenter.corednsApplyBusy) return;
  state.dnsCenter.corednsApplyBusy = true;
  state.dnsCenter.feedback = { kind: 'info', message: 'Applying CoreDNS ConfigMap' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/dns/coredns/configmap/apply', {
      method: 'POST',
      body: {
        appId: 'sdk-gateway',
        confirmApply: true,
        serverDryRun: false,
        actor: 'admin-ui',
        requestId: 'desktop-admin-coredns-apply'
      }
    });
    const result = payload.result || {};
    state.dnsCenter.corednsResult = result;
    state.dnsCenter.feedback = {
      kind: result.applied ? 'success' : (result.allowed === false ? 'error' : 'info'),
      message: `CoreDNS ${result.namespace || 'mx-dns'}/${result.configMapName || 'coredns'} ${result.status || 'apply requested'}${result.message ? `: ${result.message}` : ''}`
    };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.corednsApplyBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function syncGatewayConfigMapFromAdmin() {
  if (state.dnsCenter.gatewayBusy) return;
  state.dnsCenter.gatewayBusy = true;
  state.dnsCenter.feedback = { kind: 'info', message: 'Rendering Internal gateway ConfigMap dry-run' };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/dns/gateway/configmap/sync', {
      method: 'POST',
      body: {
        appId: 'sdk-gateway',
        gatewayApplyBackend: state.dnsCenter.gatewayBackend || 'k8s',
        mode: 'dry-run',
        requestId: 'desktop-admin-gateway-sync'
      }
    });
    const result = payload.result || {};
    state.dnsCenter.gatewayResult = result;
    state.dnsCenter.feedback = {
      kind: 'success',
      message: `Gateway ${result.namespace || 'mx-internal-shadow'}/${result.configMapName || 'mx-internal-gateway-caddy'} ${result.status || 'rendered'} with ${result.routeCount || 0} routes`
    };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.gatewayBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function applyGatewayConfigMapFromAdmin() {
  if (state.dnsCenter.gatewayApplyBusy) return;
  state.dnsCenter.gatewayApplyBusy = true;
  const gatewayBackend = state.dnsCenter.gatewayBackend || 'k8s';
  state.dnsCenter.feedback = { kind: 'info', message: `Applying Internal gateway via ${gatewayBackend === 'host-nginx' ? 'host nginx' : 'k8s Caddy'}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/dns/gateway/configmap/apply', {
      method: 'POST',
      body: {
        appId: 'sdk-gateway',
        gatewayApplyBackend: gatewayBackend,
        confirmApply: true,
        serverDryRun: false,
        actor: 'admin-ui',
        requestId: 'desktop-admin-gateway-apply'
      }
    });
    const result = payload.result || {};
    state.dnsCenter.gatewayResult = result;
    state.dnsCenter.feedback = {
      kind: result.applied ? 'success' : (result.allowed === false ? 'error' : 'info'),
      message: `Gateway ${result.mode || gatewayBackend} ${result.status || 'apply requested'}${result.message ? `: ${result.message}` : ''}`
    };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.gatewayApplyBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

async function evaluateDnsQueryFromAdmin(domain) {
  const value = String(domain || '').trim();
  state.dnsCenter.evaluateDomain = value;
  if (!value) {
    state.dnsCenter.feedback = { kind: 'error', message: 'Enter a domain before evaluating DNS.' };
    renderFoundationGrid(state.dashboard?.overview || {});
    return;
  }
  if (state.dnsCenter.evalBusy) return;
  state.dnsCenter.evalBusy = true;
  state.dnsCenter.feedback = { kind: 'info', message: `Evaluating ${value}` };
  renderFoundationGrid(state.dashboard?.overview || {});
  try {
    const payload = await fetchJson('/internal/v1/dns/evaluate', {
      method: 'POST',
      body: {
        appId: 'sdk-gateway',
        domain: value,
        requestId: 'admin-ui-dns-evaluate'
      }
    });
    state.dnsCenter.evaluateResult = payload.decision || null;
    state.dnsCenter.feedback = { kind: 'success', message: `Evaluated ${value}` };
  } catch (error) {
    state.dnsCenter.feedback = { kind: 'error', message: error.message };
  } finally {
    state.dnsCenter.evalBusy = false;
    renderFoundationGrid(state.dashboard?.overview || {});
  }
}

function renderRelayEnrollmentPanel(options = {}) {
  const result = state.relayEnrollment.result;
  const feedback = state.relayEnrollment.feedback;
  const siteId = state.deploymentKind === 'domestic'
    ? selectedDomesticSiteId()
    : 'domestic-main';
  const product = options.productId ? launcherProductNetwork(options.productId) : null;
  const draft = relayEnrollmentDraftForRender(siteId, {
    productId: product?.productId,
    mode: 'standalone'
  });
  const lease = result?.leaseId ? result : null;
  const leaseIp = state.domesticPeerDraft.leaseIp || lease?.leaseIp || '';
  const productOptions = renderRelayProductOptions(draft.productId);
  const productOptionsId = options.compact ? 'relay-product-options-compact' : 'relay-product-options';
  const title = options.title || 'Product Relay Lease';
  const actionLabel = options.actionLabel || 'Create Product Lease';
  const panelClass = options.compact ? 'foundation-operation-panel relay-lease-panel is-compact' : 'foundation-operation-panel relay-lease-panel';
  const productLabel = product
    ? `${launcherProductDisplayName(product.productId, product)} / 10.${draft.productSecondOctet}`
    : draft.productId;
  const leasePlaceholder = draft.identityKind === 'user'
    ? `10.${draft.productSecondOctet}.0.x`
    : `10.${draft.productSecondOctet}.100.x`;
  return `
    <section class="${panelClass}">
      <div class="section-title compact-title">
        <h4>${escapeHtml(title)}</h4>
        <span>${escapeHtml(leaseIp || leasePlaceholder)}</span>
      </div>
      <div class="foundation-operation-grid relay-operation-grid">
        <label class="form-field">
          <span>App / Product</span>
          ${options.lockProduct
            ? `<input autocomplete="off" value="${escapeHtml(productLabel)}" disabled /><input type="hidden" data-relay-field="productId" value="${escapeHtml(draft.productId)}" />`
            : `<input data-relay-field="productId" list="${escapeHtml(productOptionsId)}" autocomplete="off" value="${escapeHtml(draft.productId)}" placeholder="mx-h2i or luopan" />
              <datalist id="${escapeHtml(productOptionsId)}">${productOptions}</datalist>`}
        </label>
        <label class="form-field compact-field">
          <span>10.* Segment</span>
          <input data-relay-field="productSecondOctet" inputmode="numeric" min="1" max="254" type="number" value="${escapeHtml(draft.productSecondOctet)}" />
        </label>
        <input type="hidden" data-relay-field="mode" value="standalone" />
        <label class="form-field compact-field">
          <span>Identity</span>
          <select data-relay-field="identityKind">
            <option value="anonymous" ${draft.identityKind === 'anonymous' ? 'selected' : ''}>anonymous</option>
            <option value="user" ${draft.identityKind === 'user' ? 'selected' : ''}>user</option>
          </select>
        </label>
        <label class="form-field">
          <span>Domestic Site</span>
          <input data-relay-field="siteId" autocomplete="off" value="${escapeHtml(draft.siteId)}" />
        </label>
        <label class="form-field">
          <span>Install ID</span>
          <input data-relay-field="installId" autocomplete="off" value="${escapeHtml(draft.installId)}" placeholder="optional" />
        </label>
        <label class="form-field">
          <span>Device ID</span>
          <input data-relay-field="deviceId" autocomplete="off" value="${escapeHtml(draft.deviceId)}" placeholder="optional" />
        </label>
        <label class="form-field">
          <span>User ID</span>
          <input data-relay-field="userId" autocomplete="off" value="${escapeHtml(draft.userId)}" placeholder="only for user identity" />
        </label>
        <label class="form-field">
          <span>Device Label</span>
          <input data-relay-field="deviceLabel" autocomplete="off" value="${escapeHtml(draft.deviceLabel)}" placeholder="optional" />
        </label>
        <label class="form-field wide-field">
          <span>Home WG Public Key</span>
          <input data-relay-field="publicKey" autocomplete="off" value="${escapeHtml(draft.publicKey || state.domesticPeerDraft.publicKey)}" placeholder="base64 public key" />
        </label>
      </div>
      <div class="foundation-operation-actions">
        <button class="primary-button" type="button" data-relay-enroll ${state.relayEnrollment.busy ? 'disabled' : ''}>
          ${state.relayEnrollment.busy ? 'Enrolling' : escapeHtml(actionLabel)}
        </button>
        ${feedback ? `<span class="profile-feedback" data-kind="${escapeHtml(feedback.kind)}">${escapeHtml(feedback.message)}</span>` : ''}
      </div>
      <div class="foundation-list">
        <article>
          <strong>${escapeHtml(leaseIp || '-')}</strong>
          <span>${escapeHtml(lease ? `${lease.productId} / ${lease.identityKind} / ${lease.leaseProfile || 'legacy-profile'} / ${lease.launcherMode}` : `${draft.productId} / ${draft.identityKind} / ${draft.mode}`)}</span>
          <small>${escapeHtml(lease?.leaseId || state.domesticPeerDraft.publicKey || draft.publicKey || '-')}</small>
        </article>
      </div>
    </section>
  `;
}

function selectedDomesticSiteId() {
  const pipeline = asArray(state.dashboard?.siteSlotPipelines)
    .find((item) => item.kind === 'domestic' && item.siteId === state.selectedSiteId)
    || asArray(state.dashboard?.siteSlotPipelines).find((item) => item.kind === 'domestic');
  return pipeline?.siteId || 'domestic-main';
}

function renderEvidenceHistory(pipelines) {
  const allRows = asArray(pipelines)
    .slice()
    .sort((left, right) => String(right.latestUpdatedAt || '').localeCompare(String(left.latestUpdatedAt || '')));
  const meta = evidenceSubsectionMeta[state.adminSubsection] || evidenceSubsectionMeta.overview;
  const scopedRows = evidenceRowsForSubsection(allRows, state.adminSubsection);
  const rows = scopedRows.slice(0, 24);
  const scopeCard = `
    <article class="history-scope-card">
      <div>
        <span class="site-kind">Evidence</span>
        <strong>${escapeHtml(meta.title)}</strong>
        <p>${escapeHtml(meta.subtitle)}</p>
      </div>
      <span>${escapeHtml(String(scopedRows.length))} / ${escapeHtml(String(allRows.length))}</span>
    </article>
  `;
  if (!rows.length) {
    evidenceHistory.innerHTML = `${scopeCard}<div class="empty-state">No history for this subsystem yet</div>`;
    return;
  }
  evidenceHistory.innerHTML = scopeCard + rows.map((pipeline) => `
    <button class="history-row" type="button" data-plan-id="${escapeHtml(pipeline.planId)}" data-kind="${escapeHtml(pipeline.kind)}">
      <strong>${escapeHtml(pipeline.siteId)}</strong>
      <span>${escapeHtml(pipeline.kind)}</span>
      <span>${escapeHtml(pipeline.currentStage)}</span>
      <span>${escapeHtml(pipeline.latestStatus)}</span>
      <span>${formatTime(pipeline.latestUpdatedAt)}</span>
    </button>
  `).join('');
  for (const row of evidenceHistory.querySelectorAll('.history-row')) {
    row.addEventListener('click', () => {
      state.adminMenu = 'operations';
      state.adminSection = 'deployment';
      state.deploymentKind = row.dataset.kind === 'domestic' ? 'domestic' : 'oversea';
      state.adminSubsection = state.deploymentKind;
      void refreshPipelineDetail(row.dataset.planId);
      renderAdminShell();
    });
  }
}

function evidenceRowsForSubsection(rows, subsection) {
  if (subsection === 'executions') {
    return rows.filter((row) => row.currentStage === 'execution' || Number(row.counts?.executions || 0) > 0);
  }
  if (subsection === 'runner-sessions') {
    return rows.filter((row) => row.currentStage === 'runner-session' || Number(row.counts?.runnerSessions || 0) > 0);
  }
  if (subsection === 'worker-jobs') {
    return rows.filter((row) => row.currentStage === 'worker-job' || Number(row.counts?.workerJobs || 0) > 0);
  }
  if (subsection === 'worker-reports') {
    return rows.filter((row) => row.currentStage === 'worker-report' || Number(row.counts?.workerReports || 0) > 0);
  }
  if (subsection === 'rollback') {
    return rows.filter((row) => String(row.currentStage || '').includes('rollback')
      || Number(row.counts?.rollbackExecutions || 0) > 0
      || Number(row.counts?.rollbackReports || 0) > 0);
  }
  if (subsection === 'release-gate') {
    return rows.filter((row) => asArray(row.actionHints).some((action) => String(action.actionId || action.label || '').includes('release'))
      || String(row.currentStage || '').includes('gate')
      || String(row.latestStatus || '').includes('gate'));
  }
  return rows;
}

function renderAdminLoading() {
  state.currentPipeline = null;
  state.sshProfileBootstrap = null;
  state.awxProviders = [];
  state.awxRuntimePolicies = [];
  state.awxProviderCheck = null;
  renderAdminShell();
  closeEvidenceDrawer();
  adminGenerated.textContent = 'Loading';
  renderConsoleStatus({
    internal: 'Loading',
    store: 'connecting to Internal',
    provider: 'Worker V1',
    gate: 'loading gates',
    evidence: '0',
    osScope: 'Ubuntu + CentOS',
    principal: 'Resolving operator',
    principalScope: 'RBAC loading'
  });
  sshProfileCount.textContent = '0';
  sshProfileList.innerHTML = '<div class="empty-state">Loading SSH profiles</div>';
  renderSshProfileFeedback();
  renderSshProfileSaveState();
  renderSshProfileBootstrap();
  renderSshProfileReadiness();
  awxProviderCount.textContent = '0';
  awxProviderList.innerHTML = '<div class="empty-state">Loading AWX providers</div>';
  renderAwxProviderFeedback();
  renderAwxProviderSaveState();
  renderAwxProviderCheck();
  renderAwxRuntimeGates();
  pipelineList.innerHTML = '<div class="empty-state">Loading pipelines</div>';
  pipelineTimeline.innerHTML = '';
  pipelineSummary.textContent = '';
  pipelineStepper.innerHTML = '';
  pipelineActions.innerHTML = '';
  siteWorkbench.innerHTML = '<div class="empty-state">Loading site workspace</div>';
  renderSetupGuidance(null, []);
  renderDashboardGuidance();
  renderInspector({ mode: 'loading' });
}

function renderAdminError(error) {
  const access = adminAccessPresentation(error);
  state.currentPipeline = null;
  state.sshProfileBootstrap = null;
  state.awxProviders = [];
  state.awxRuntimePolicies = [];
  state.awxProviderCheck = null;
  renderAdminShell();
  closeEvidenceDrawer();
  adminGenerated.textContent = access.title;
  renderConsoleStatus({
    internal: access.internal,
    store: error.message,
    provider: 'Unavailable',
    gate: 'blocked',
    evidence: '0',
    osScope: 'Ubuntu + CentOS',
    principal: 'Unknown',
    principalScope: access.title
  });
  metricSiteSlots.textContent = '0';
  metricRollbacks.textContent = '0';
  metricReleases.textContent = '0';
  metricTests.textContent = '0';
  sshProfileCount.textContent = '0';
  sshProfileList.innerHTML = `<div class="empty-state">${escapeHtml(access.title)}</div>`;
  sshProfileFeedback.textContent = '';
  sshProfileFeedback.removeAttribute('data-kind');
  renderSshProfileSaveState();
  renderSshProfileBootstrap();
  renderSshProfileReadiness();
  awxProviderCount.textContent = '0';
  awxProviderList.innerHTML = `<div class="empty-state">${escapeHtml(access.title)}</div>`;
  awxProviderFeedback.textContent = '';
  awxProviderFeedback.removeAttribute('data-kind');
  renderAwxProviderSaveState();
  renderAwxProviderCheck();
  renderAwxRuntimeGates();
  pipelineCount.textContent = '0';
  pipelineHealth.textContent = access.title;
  pipelineHealth.dataset.health = access.health;
  pipelineList.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  pipelineSummary.textContent = '';
  pipelineStepper.innerHTML = '';
  pipelineActions.innerHTML = '';
  pipelineTimeline.innerHTML = '';
  siteWorkbench.innerHTML = '';
  foundationGrid.innerHTML = '';
  evidenceHistory.innerHTML = '';
  renderSetupGuidance(null, []);
  renderDashboardGuidance();
  renderInspector({ mode: 'error', message: error.message, code: error.code });
}

function renderAdminDashboard(dashboard) {
  renderAdminShell();
  const overview = dashboard.overview || {};
  const principal = dashboard.actionPolicy?.principal;
  state.launcherServiceVipSmokes = asArray(dashboard.launcherServiceVipSmokes);
  state.launcherServiceVipSmokesError = null;
  state.awxProviders = asArray(dashboard.awxProviders);
  state.awxRuntimePolicies = asArray(dashboard.runtimeFeaturePolicies);
  renderConsoleStatus({
    internal: overview.siteId || 'Internal',
    store: `${overview.storeDriver || 'store'} / ${formatTime(dashboard.generatedAt)}`,
    provider: consoleProviderLabel(dashboard),
    gate: consoleGateLabel(dashboard),
    evidence: String(consoleEvidenceTotal(dashboard.siteSlotPipelines || [])),
    osScope: 'Ubuntu + CentOS/RHEL',
    principal: principal?.displayName || principal?.principalId || 'Shadow operator',
    principalScope: principal?.roles?.length ? principal.roles.join(' / ') : 'RBAC shadow'
  });
  adminGenerated.textContent = principal
    ? `Snapshot ${formatTime(dashboard.generatedAt)} / ${principal.displayName}`
    : `Snapshot ${formatTime(dashboard.generatedAt)}`;
  metricSiteSlots.textContent = String(overview.siteSlotPlans || 0);
  metricRollbacks.textContent = String(overview.siteSlotRollbackExecutions || 0);
  metricReleases.textContent = String(overview.releaseManagementPlans || 0);
  metricTests.textContent = String(overview.testRuns || 0);
  renderSshProfiles(state.sshProfiles);
  renderAwxProviders(state.awxProviders);
  renderAwxRuntimeGates();
  renderDeploymentWorkbench(dashboard.siteSlotPipelines || []);
  renderPipelineList(dashboard.siteSlotPipelines || []);
  renderFoundationGrid(overview);
  renderEvidenceHistory(dashboard.siteSlotPipelines || []);
  renderDashboardGuidance();
  updateTopologyFromPipelines(dashboard.siteSlotPipelines || []);
  renderInspector();
  scheduleInternalPeerRuntimeStatusRefreshFromDashboard(dashboard.siteSlotPipelines || []);
}

function renderConsoleStatus(input) {
  consoleInternalState.textContent = input.internal;
  consoleStoreDriver.textContent = input.store;
  consoleExecutionProvider.textContent = input.provider;
  consoleGateState.textContent = input.gate;
  consoleEvidenceCount.textContent = input.evidence;
  consoleOsScope.textContent = input.osScope;
  consolePrincipal.textContent = input.principal;
  consolePrincipalScope.textContent = input.principalScope;
}

function consoleProviderLabel(dashboard) {
  const providers = asArray(dashboard.awxProviders);
  const activeAwx = providers.find((provider) => provider && provider.status === 'active');
  if (activeAwx) {
    const name = String(activeAwx.name || activeAwx.providerId || 'AWX provider');
    return activeAwx.baseUrl ? `AWX shadow / ${name}` : 'AWX shadow / config-only';
  }
  const actions = asArray(dashboard.actionPolicy?.actions);
  const hasAwxShadow = actions.some((action) => String(action.actionId || '').includes('awx-shadow'));
  const hasRemoteSsh = actions.some((action) => String(action.actionId || '').includes('remote-ssh'));
  if (hasAwxShadow) return 'AWX shadow / SSH fallback';
  return hasRemoteSsh ? 'remote-ssh / AWX-ready' : 'Worker V1 / AWX-ready';
}

function consoleGateLabel(dashboard) {
  const actions = asArray(dashboard.actionPolicy?.actions);
  const allowed = actions.filter((action) => action.allowed).length;
  const gated = actions.filter((action) => action.gate && action.gate !== 'none').length;
  return `${allowed} allowed / ${gated} gated`;
}

function consoleEvidenceTotal(pipelines) {
  return asArray(pipelines).reduce((sum, pipeline) => {
    const counts = pipeline.counts || {};
    return sum
      + Number(counts.workerReports || 0)
      + Number(counts.rollbackReports || 0)
      + Number(counts.executions || 0)
      + Number(counts.runnerSessions || 0);
  }, 0);
}

function renderInspector(options = {}) {
  if (options.mode === 'loading') {
    inspectorKind.textContent = 'Inspector';
    inspectorTitle.textContent = 'Loading Internal';
    inspectorMeta.textContent = 'Waiting for dashboard, pipelines, and provider state.';
    inspectorStatus.textContent = 'ready';
    inspectorStatus.dataset.health = 'ready';
    inspectorFacts.innerHTML = renderInspectorFacts([
      ['Internal', 'loading'],
      ['Provider', 'Worker V1'],
      ['OS Scope', 'Ubuntu + CentOS/RHEL'],
      ['Evidence', 'pending']
    ]);
    inspectorNext.innerHTML = '<div class="empty-state">Loading action gates.</div>';
    inspectorEvidence.innerHTML = '<div class="empty-state">Loading timeline.</div>';
    return;
  }
  if (options.mode === 'error') {
    const access = adminAccessPresentation(options);
    inspectorKind.textContent = 'Inspector';
    inspectorTitle.textContent = access.title;
    inspectorMeta.textContent = options.message || 'Cannot load Internal state.';
    inspectorStatus.textContent = access.health;
    inspectorStatus.dataset.health = access.health;
    inspectorFacts.innerHTML = renderInspectorFacts([
      ['Internal', access.internal],
      ['Provider', 'not loaded'],
      ['OS Scope', 'Ubuntu + CentOS/RHEL'],
      ['Evidence', 'not loaded']
    ]);
    inspectorNext.innerHTML = `<div class="empty-state">${escapeHtml(access.next)}</div>`;
    inspectorEvidence.innerHTML = '<div class="empty-state">No evidence loaded.</div>';
    return;
  }

  const dashboard = state.dashboard;
  if (!dashboard) return renderInspector({ mode: 'loading' });

  const selectedSite = state.deploymentKind === 'oversea' ? selectedOverseaSite() : null;
  const currentSummary = state.currentPipeline?.summary || null;
  const summary = currentSummary && (!state.selectedSiteId || currentSummary.siteId === state.selectedSiteId)
    ? currentSummary
    : activePipelineForCurrentDeployment(dashboard.siteSlotPipelines || []);
  const profile = inspectorSshProfile(summary?.kind || state.deploymentKind, summary?.siteId || selectedSite?.siteId || state.selectedSiteId);
  const kind = state.adminSection === 'deployment' ? (summary?.kind || state.deploymentKind) : state.adminSection;
  const title = state.adminSection === 'deployment'
    ? (selectedSite?.siteId || summary?.siteId || `${kind} slot`)
    : state.adminSection === 'foundations'
      ? (internalSubsectionMeta[state.adminSubsection]?.title || 'Internal foundations')
      : state.adminSection === 'dashboard'
        ? 'I-HDO Dashboard'
        : (evidenceSubsectionMeta[state.adminSubsection]?.title || 'Evidence history');
  const dashboardRuntimeHealth = state.adminSection === 'dashboard' ? internalPeerRuntimeHealth() : null;
  const dashboardRuntimeReady = dashboardRuntimeHealth === 'passed' || dashboardRuntimeHealth === 'ready';
  const dashboardRuntimeStatus = dashboardRuntimeReady ? state.internalPeer.runtimeStatus : null;
  const health = dashboardRuntimeHealth || normalizeStageStatus(summary?.health || selectedSite?.status || 'ready');
  const statusText = dashboardRuntimeHealth || summary?.health || selectedSite?.status || 'ready';
  const stageText = dashboardRuntimeStatus ? 'live-runtime' : summary?.currentStage || '-';
  const latestText = dashboardRuntimeStatus ? dashboardRuntimeStatus.status || dashboardRuntimeHealth : summary?.latestStatus || selectedSite?.status || '-';
  const updatedText = dashboardRuntimeStatus ? dashboardRuntimeStatus.checkedAt : summary?.latestUpdatedAt;

  inspectorKind.textContent = kind;
  inspectorTitle.textContent = title;
  inspectorMeta.textContent = inspectorMetaText(summary, selectedSite);
  inspectorStatus.textContent = statusText;
  inspectorStatus.dataset.health = health;
  inspectorFacts.innerHTML = renderInspectorFacts([
    ['Host', selectedSite?.host || profile?.host || '-'],
    ['SSH Profile', selectedSite?.sshProfile?.profileId || profile?.profileId || '-'],
    ['Provider', consoleProviderLabel(dashboard)],
    ['OS Scope', 'Ubuntu + CentOS/RHEL'],
    ['Stage', stageText],
    ['Latest', latestText],
    ['Updated', formatTime(updatedText)],
    ['Objects', summary ? String(pipelineObjectCount(summary)) : '-']
  ]);
  inspectorNext.innerHTML = dashboardRuntimeStatus
    ? renderInspectorRuntimeNextAction(dashboardRuntimeStatus)
    : renderInspectorNextAction(summary, selectedSite);
  const timeline = summary && currentSummary?.siteId === summary.siteId ? state.currentPipeline?.timeline : [];
  renderInspectorEvidence(timeline || []);
}

function inspectorMetaText(summary, site) {
  if (state.adminSection === 'dashboard') return 'Topology, platform health, and next setup lanes.';
  if (state.adminSection === 'foundations') {
    return internalSubsectionMeta[state.adminSubsection]?.subtitle || 'Internal truth, platform services, and admin mutation boundaries.';
  }
  if (state.adminSection === 'evidence') {
    return evidenceSubsectionMeta[state.adminSubsection]?.subtitle || 'Recent plan, runner, worker, rollback, and report evidence.';
  }
  if (summary) return `${summary.currentStage || 'stage pending'} / ${summary.latestStatus || 'status pending'} / ${formatTime(summary.latestUpdatedAt)}`;
  if (site) return `${site.host || 'host pending'} / ${site.status || 'planned'}`;
  return 'Select a site or pipeline to inspect.';
}

function inspectorSshProfile(kind, siteId) {
  if (!siteId) return null;
  return asArray(state.sshProfiles)
    .filter((profile) => profile.kind === kind && profile.siteId === siteId)
    .sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')))[0] || null;
}

function renderInspectorFacts(rows) {
  return rows.map(([label, value]) => `
    <div>
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(value || '-')}</dd>
    </div>
  `).join('');
}

function renderInspectorNextAction(summary, site = null) {
  const actions = asArray(summary?.actionHints);
  const action = state.selectedAction || preferredNextAction(actions) || null;
  if (!action) {
    if (site) return renderInspectorSiteNextAction(site);
    return '<div class="empty-state">No gated action for the selected object.</div>';
  }
  return `
    <article class="inspector-action" data-allowed="${action.allowed ? 'true' : 'false'}">
      <span class="risk-chip" data-risk="${escapeHtml(action.risk || 'low')}">${escapeHtml(action.risk || 'low')}</span>
      <strong>${escapeHtml(action.label || action.actionId || 'action')}</strong>
      <small>${escapeHtml(action.gate || 'none')} / ${escapeHtml(action.allowed ? 'allowed' : 'locked')}</small>
      ${action.reason ? `<p>${escapeHtml(action.reason)}</p>` : ''}
    </article>
  `;
}

function renderInspectorRuntimeNextAction(runtimeStatus) {
  const health = internalPeerRuntimeHealth({ requireFresh: false }) || 'ready';
  const checkedAt = runtimeStatus?.checkedAt ? `checked ${formatTime(runtimeStatus.checkedAt)}` : 'runtime checked';
  return `
    <article class="inspector-action" data-allowed="true">
      <span class="risk-chip" data-risk="low">low</span>
      <strong>Internal Service Peer Ready</strong>
      <small>${escapeHtml(health)} / ${escapeHtml(checkedAt)}</small>
      <p>host-owned mx-internal-svc is the current runtime truth for the H-D-I path.</p>
    </article>
  `;
}

function renderInspectorSiteNextAction(site) {
  const profile = inspectorSshProfile(site.kind || state.deploymentKind, site.siteId);
  const profileReady = Boolean(profile?.profileId && profile?.identityFile);
  const label = !profile?.profileId
    ? 'Save SSH Profile'
    : profileReady
      ? 'Shadow Setup'
      : 'Complete SSH Access';
  const detail = !profile?.profileId
    ? 'Config Center profile required'
    : profileReady
      ? 'ready to create plan / runner / AWX job'
      : 'identity file or bootstrap key required';
  return `
    <article class="inspector-action" data-allowed="${profileReady ? 'true' : 'false'}">
      <span class="risk-chip" data-risk="${profileReady ? 'medium' : 'low'}">${profileReady ? 'medium' : 'low'}</span>
      <strong>${escapeHtml(label)}</strong>
      <small>${escapeHtml(site.status || 'planned')} / ${escapeHtml(detail)}</small>
    </article>
  `;
}

function renderInspectorEvidence(timeline) {
  const entries = asArray(timeline).slice(-5).reverse();
  if (!entries.length) {
    inspectorEvidence.innerHTML = '<div class="empty-state">No timeline evidence loaded.</div>';
    return;
  }
  inspectorEvidence.innerHTML = entries.map((entry, index) => `
    <button class="inspector-evidence-row" type="button" data-inspector-evidence-index="${index}">
      <span class="timeline-dot"></span>
      <strong>${escapeHtml(entry.title)}</strong>
      <small>${escapeHtml(entry.kind)} / ${escapeHtml(entry.status)} / ${formatTime(entry.at)}</small>
    </button>
  `).join('');
  for (const button of inspectorEvidence.querySelectorAll('[data-inspector-evidence-index]')) {
    button.addEventListener('click', () => {
      const entry = entries[Number(button.dataset.inspectorEvidenceIndex)];
      if (entry) openEvidenceDrawer(entry);
    });
  }
}

function renderPipelineList(pipelines) {
  const sites = deploymentSites(pipelines, deploymentPipelineKind());
  pipelineCount.textContent = String(sites.length);
  if (sites.length === 0) {
    pipelineList.innerHTML = `<div class="empty-state">No ${escapeHtml(deploymentKindLabel(state.deploymentKind))} sites</div>`;
    return;
  }
  pipelineList.innerHTML = sites.map((site) => {
    const pipeline = site.activePipeline;
    const runs = sitePipelinesForDisplay(site);
    return `
    <article class="pipeline-site">
      <button class="pipeline-item ${site.siteId === state.selectedSiteId && pipeline.planId === state.selectedPlanId ? 'is-selected' : ''}" type="button" data-site-id="${escapeHtml(site.siteId)}" data-plan-id="${escapeHtml(pipeline.planId)}">
        <span class="pipeline-top">
          <strong>${escapeHtml(site.siteId)}</strong>
          <span class="health-chip" data-health="${escapeHtml(pipeline.health)}">${escapeHtml(pipeline.health)}</span>
        </span>
        <span class="pipeline-meta">${escapeHtml(site.kind)} / ${escapeHtml(pipeline.currentStage)} / ${escapeHtml(pipeline.latestStatus)}</span>
        ${renderPipelineFailureSummary(pipeline, { compact: true })}
        <span class="pipeline-counts">${pipelineObjectCount(pipeline)} active objects / ${site.pipelines.length} history</span>
        <span class="pipeline-selected-role">${escapeHtml(sitePipelineRoleLabel(site, pipeline))}</span>
      </button>
      <div class="pipeline-run-strip" aria-label="${escapeHtml(site.siteId)} history runs">
        ${runs.map((run) => `
          <button
            class="pipeline-run ${run.planId === state.selectedPlanId ? 'is-selected' : ''}"
            type="button"
            data-site-id="${escapeHtml(site.siteId)}"
            data-plan-id="${escapeHtml(run.planId)}"
            title="${escapeHtml(run.currentStage)} / ${escapeHtml(run.latestStatus)} / ${formatTime(run.latestUpdatedAt)}"
          >
            <span class="health-dot" data-health="${escapeHtml(run.health)}"></span>
            <strong>${escapeHtml(run.currentStage)}</strong>
            <small>${formatTime(run.latestUpdatedAt)}</small>
          </button>
        `).join('')}
      </div>
    </article>
  `;
  }).join('');
  for (const item of pipelineList.querySelectorAll('.pipeline-item, .pipeline-run')) {
    item.addEventListener('click', () => {
      state.selectedSiteId = item.dataset.siteId || null;
      void refreshPipelineDetail(item.dataset.planId);
    });
  }
}

function renderPipelineSelection() {
  for (const item of pipelineList.querySelectorAll('.pipeline-item, .pipeline-run')) {
    item.classList.toggle(
      'is-selected',
      item.dataset.siteId === state.selectedSiteId && item.dataset.planId === state.selectedPlanId
    );
  }
}

function sitePipelinesForDisplay(site) {
  const activeId = site.activePipeline?.planId || '';
  const latestId = site.latestPipeline?.planId || '';
  const runs = asArray(site.pipelines)
    .slice()
    .sort((left, right) => String(right.latestUpdatedAt || '').localeCompare(String(left.latestUpdatedAt || '')));
  const pinned = [site.activePipeline, site.latestPipeline].filter(Boolean);
  return [...pinned, ...runs]
    .filter((pipeline, index, all) => pipeline && all.findIndex((item) => item?.planId === pipeline.planId) === index)
    .slice(0, activeId === latestId ? 4 : 5);
}

function sitePipelineRoleLabel(site, pipeline) {
  if (site.activePipeline?.planId === pipeline.planId && site.latestPipeline?.planId === pipeline.planId) return 'recommended + latest';
  if (site.activePipeline?.planId === pipeline.planId) return 'recommended';
  if (site.latestPipeline?.planId === pipeline.planId) return 'latest';
  return isFailedOrRollbackPipeline(pipeline) ? 'history' : 'run';
}

function renderPipelineDetail(pipeline) {
  state.currentPipeline = pipeline;
  const summary = pipeline.summary;
  const actions = summary.actionHints || [];
  pipelineHealth.textContent = summary.health;
  pipelineHealth.dataset.health = summary.health;
  focusTopologyNode(summary.kind);
  if (state.selectedAction && !actions.some((action) => sameAction(action, state.selectedAction))) {
    state.selectedAction = null;
  }
  renderCurrentPipelineSummary();
  const timeline = pipeline.timeline || [];
  pipelineStepper.innerHTML = renderPipelineStepper(pipeline);
  renderSetupGuidance(pipeline, actions);
  renderPipelineActions(actions);
  pipelineTimeline.innerHTML = timeline.map((entry, index) => `
    <li
      class="timeline-entry ${entry.id === state.selectedTimelineEntryId ? 'is-selected' : ''}"
      data-kind="${escapeHtml(entry.kind)}"
      data-entry-id="${escapeHtml(entry.id)}"
    >
      <button class="timeline-button" type="button" data-timeline-index="${index}">
        <span class="timeline-dot"></span>
        <span class="timeline-content">
          <span class="timeline-head">
            <strong>${escapeHtml(entry.title)}</strong>
            <span>${formatTime(entry.at)}</span>
          </span>
          <span class="timeline-meta">${escapeHtml(entry.kind)} / ${escapeHtml(entry.status)}</span>
          ${entry.nextActions && entry.nextActions.length ? `<span class="timeline-actions">${entry.nextActions.map(escapeHtml).join(' / ')}</span>` : ''}
        </span>
      </button>
    </li>
  `).join('');
  for (const button of pipelineTimeline.querySelectorAll('.timeline-button')) {
    button.addEventListener('click', () => {
      const entry = timeline[Number(button.dataset.timelineIndex)];
      if (entry) openEvidenceDrawer(entry);
    });
  }
  if (!timeline.some((entry) => entry.id === state.selectedTimelineEntryId)) {
    closeEvidenceDrawer();
  }
  if (state.adminSection === 'deployment') {
    renderDeploymentWorkbench(state.dashboard?.siteSlotPipelines || []);
  }
  renderInspector();
}

function renderCurrentPipelineSummary() {
  if (!state.currentPipeline) {
    pipelineSummary.textContent = '';
    return;
  }
  const summary = state.currentPipeline.summary || {};
  pipelineSummary.innerHTML = `
    <span><strong>${escapeHtml(summary.siteId)}</strong></span>
    <span>${escapeHtml(summary.kind)}</span>
    <span>${escapeHtml(summary.currentStage)}</span>
    <span>${escapeHtml(summary.latestStatus)}</span>
    <span>${formatTime(summary.latestUpdatedAt)}</span>
    ${renderPipelineFailureSummary(summary, { compact: true })}
    ${renderMihomoReachabilityStrip(summary)}
  `;
}

function renderMihomoReachabilityStrip(summary) {
  if (summary.kind !== 'oversea') return '';
  if (state.mihomoReachabilityError && state.mihomoReachabilitySiteId === summary.siteId) {
    return `
      <span class="reachability-strip" data-status="blocked">
        <strong>Launcher Network</strong>
        <span>${escapeHtml(state.mihomoReachabilityError)}</span>
      </span>
    `;
  }
  const reachability = state.mihomoReachabilitySiteId === summary.siteId ? state.mihomoReachability : null;
  if (!reachability) {
    return `
      <span class="reachability-strip" data-status="planned">
        <strong>Launcher Network</strong>
        <span>loading reachability</span>
      </span>
    `;
  }
  const domesticRelay = asArray(reachability.stages).find((stage) => stage.stageId === 'domestic-wg-relay');
  const h2iDns = asArray(reachability.stages).find((stage) => stage.stageId === 'h2i-internal-dns');
  if (isOverseaDeliveryUnverified(reachability)) {
    return `<span class="reachability-strip" data-status="planned">
      <strong>终端链路待验证</strong>
      <span>Domestic WG / H2I / Internal DNS 尚无终端实测结果</span>
    </span>`;
  }
  const status = reachability.verdict === 'h-endpoint-ready' ? 'passed' : reachability.verdict === 'blocked' ? 'blocked' : 'ready';
  return `
    <span class="reachability-strip" data-status="${escapeHtml(status)}">
      <strong>${escapeHtml(reachability.verdict)}</strong>
      <span>${escapeHtml(reachability.currentBoundary)}</span>
      <span>Domestic WG ${escapeHtml(domesticRelay?.status || 'unknown')}</span>
      <span>H2I DNS ${escapeHtml(h2iDns?.status || 'unknown')}</span>
      <span>${escapeHtml(reachability.gates?.domesticGatewayIp || '10.88.0.1')}</span>
    </span>
  `;
}

function renderPipelineStepper(pipeline) {
  const steps = pipelineStepperSteps(pipeline);
  return `
    <section class="workflow-stepper" aria-label="Site slot workflow">
      ${steps.map((step, index) => `
        <div class="workflow-step" data-status="${escapeHtml(step.status)}">
          <span class="workflow-step-index">${index + 1}</span>
          <strong>${escapeHtml(step.label)}</strong>
          <small>${escapeHtml(step.detail)}</small>
        </div>
      `).join('')}
    </section>
  `;
}

function pipelineStepperSteps(pipeline) {
  const plan = pipeline.plan || {};
  const executions = asArray(pipeline.executions);
  const runnerSessions = asArray(pipeline.runnerSessions);
  const workerJobs = asArray(pipeline.workerJobs);
  const workerReports = asArray(pipeline.workerReports);
  const actionHints = asArray(pipeline.summary?.actionHints);
  const preflight = latestItem(executions.filter((execution) => execution.action === 'preflight'), 'createdAt');
  const apply = latestItem(executions.filter((execution) => execution.action === 'apply'), 'createdAt');
  const runner = latestItem(runnerSessions, 'startedAt');
  const workerJob = latestItem(workerJobs, 'createdAt');
  const workerReport = latestItem(workerReports, 'createdAt');
  const probeAction = actionHints.find((action) => action.actionId === 'site-slot.worker-run.remote-ssh-readonly-probe');
  return [
    {
      label: 'SSH Profile',
      status: plan.ssh?.profileId ? normalizeStageStatus(plan.ssh.profileStatus || 'ready') : 'planned',
      detail: plan.ssh?.profileId || 'not linked'
    },
    {
      label: 'Plan',
      status: normalizeStageStatus(plan.status),
      detail: plan.status || 'planned'
    },
    {
      label: 'Preflight',
      status: preflight ? normalizeStageStatus(preflight.status) : 'planned',
      detail: preflight ? preflight.status : 'not started'
    },
    {
      label: 'Apply',
      status: apply ? normalizeStageStatus(apply.status) : 'planned',
      detail: apply ? apply.confirmApply ? 'confirmed' : apply.status : 'not started'
    },
    {
      label: 'Runner',
      status: runner ? normalizeStageStatus(runner.status) : 'planned',
      detail: runner ? `${runner.mode} / ${runner.status}` : 'not started'
    },
    {
      label: 'Worker Job',
      status: workerJob ? normalizeStageStatus(workerJob.status) : 'planned',
      detail: workerJob ? `${workerJob.worker?.kind || 'worker'} / ${workerJob.status}` : 'not created'
    },
    {
      label: 'Read-only Probe',
      status: workerReport ? 'passed' : probeAction ? probeAction.allowed ? 'ready' : 'blocked' : 'planned',
      detail: workerReport ? 'covered by report' : probeAction ? probeAction.allowed ? 'ready' : probeAction.reason : 'not available'
    },
    {
      label: 'Evidence',
      status: workerReport ? normalizeStageStatus(workerReport.status) : 'planned',
      detail: workerReport ? `${workerReport.status} report` : 'not recorded'
    }
  ];
}

function normalizeStageStatus(status) {
  if (status === 'passed' || status === 'completed' || status === 'active') return 'passed';
  if (status === 'ready' || status === 'ready-for-preflight' || status === 'queued') return 'ready';
  if (status === 'running') return 'running';
  if (status === 'rollback') return 'rollback';
  if (status === 'failed' || status === 'rollback-required') return 'failed';
  if (status === 'blocked' || status === 'requires-confirmation' || status === 'paused') return 'blocked';
  // A retired machine is not 'planned' (not-yet-deployed); render it as its own neutral state.
  if (status === 'archived') return 'archived';
  return 'planned';
}

function latestItem(items, key) {
  return asArray(items).slice().sort((left, right) => String(left?.[key] || '').localeCompare(String(right?.[key] || ''))).pop() || null;
}

function consumePendingEvidenceFocus(pipeline) {
  const focus = state.pendingEvidenceFocus;
  if (!focus || !pipeline) return;
  const planId = pipeline.summary?.planId;
  if (focus.planId && focus.planId !== planId) return;
  const entry = asArray(pipeline.timeline).find((item) => item.kind === focus.kind && item.id === focus.id);
  state.pendingEvidenceFocus = null;
  if (entry) openEvidenceDrawer(entry);
}

function renderEmptyPipeline() {
  state.currentPipeline = null;
  closeEvidenceDrawer();
  pipelineHealth.textContent = 'Idle';
  pipelineHealth.dataset.health = 'planned';
  pipelineSummary.textContent = '';
  pipelineStepper.innerHTML = '';
  state.currentActions = [];
  state.selectedAction = null;
  pipelineActions.innerHTML = '';
  pipelineTimeline.innerHTML = '<li class="empty-state">No pipeline selected</li>';
  renderSetupGuidance(null, []);
  renderInspector();
}

function openEvidenceDrawer(entry) {
  const evidence = buildEvidenceView(state.currentPipeline, entry);
  if (!evidence) return;
  state.selectedTimelineEntryId = entry.id;
  renderEvidenceDrawer(evidence);
  evidenceDrawer.hidden = false;
  evidenceBackdrop.hidden = false;
  updateTimelineSelectedState();
}

function closeEvidenceDrawer() {
  state.selectedTimelineEntryId = null;
  evidenceDrawer.hidden = true;
  evidenceBackdrop.hidden = true;
  updateTimelineSelectedState();
}

function updateTimelineSelectedState() {
  let selectedItem = null;
  for (const item of pipelineTimeline.querySelectorAll('.timeline-entry')) {
    const selected = item.dataset.entryId === state.selectedTimelineEntryId;
    item.classList.toggle('is-selected', selected);
    if (selected) selectedItem = item;
  }
  if (selectedItem && !evidenceDrawer.hidden) {
    selectedItem.scrollIntoView({ block: 'nearest' });
  }
}

function buildEvidenceView(pipeline, entry) {
  const object = evidenceObjectForEntry(pipeline, entry);
  if (!object) return null;
  const steps = evidenceStepsFor(pipeline, entry.kind, object);
  return {
    entry,
    object,
    steps,
    awxSummary: awxSummaryForEvidence(object, steps),
    summary: evidenceSummaryFields(object, entry, steps)
  };
}

function evidenceObjectForEntry(pipeline, entry) {
  if (!pipeline || !entry) return null;
  if (entry.kind === 'plan') return pipeline.plan?.planId === entry.id ? pipeline.plan : null;
  if (entry.kind === 'execution') return findById(pipeline.executions, 'runId', entry.id);
  if (entry.kind === 'runner-session') return findById(pipeline.runnerSessions, 'sessionId', entry.id);
  if (entry.kind === 'worker-job') return findById(pipeline.workerJobs, 'jobId', entry.id);
  if (entry.kind === 'worker-report') return findById(pipeline.workerReports, 'reportId', entry.id);
  if (entry.kind === 'rollback-execution') return findById(pipeline.rollbackExecutions, 'rollbackExecutionId', entry.id);
  if (entry.kind === 'rollback-report') return findById(pipeline.rollbackReports, 'rollbackReportId', entry.id);
  return null;
}

function evidenceStepsFor(pipeline, kind, object) {
  if (kind === 'plan') return planSteps(object);
  if (kind === 'execution') return asArray(object.steps).map((step) => normalizeStep(step));
  if (kind === 'runner-session') return asArray(object.stepResults).map((step) => normalizeStep(step));
  if (kind === 'worker-job') return asArray(object.steps).map((step) => normalizeStep(step));
  if (kind === 'worker-report') {
    const job = findById(pipeline.workerJobs, 'jobId', object.jobId);
    return enrichStepReports(object.stepReports, job?.steps);
  }
  if (kind === 'rollback-execution') return asArray(object.stepResults).map((step) => normalizeStep(step));
  if (kind === 'rollback-report') {
    const execution = findById(pipeline.rollbackExecutions, 'rollbackExecutionId', object.rollbackExecutionId);
    return enrichStepReports(object.stepReports, execution?.stepResults, execution?.rollbackPlan?.steps);
  }
  return [];
}

function planSteps(plan) {
  const phases = asArray(plan.deploymentPhases).flatMap((phase) => {
    const commands = asArray(phase.commands);
    return commands.map((command, index) => normalizeStep({
      stepId: `${phase.phaseId}-${index + 1}`,
      order: index + 1,
      title: phase.title,
      target: phase.target,
      status: phase.required ? 'required' : 'optional',
      command,
      requiresRoot: null
    }));
  });
  if (phases.length > 0) return phases;
  return asArray(plan.preflightChecks).map((check, index) => normalizeStep({
    stepId: check.checkId,
    order: index + 1,
    title: check.title,
    target: check.stage,
    status: check.severity,
    command: check.command,
    requiresRoot: check.requiresRoot
  }));
}

function enrichStepReports(reports, ...metadataSources) {
  const metadataByStepId = new Map();
  for (const source of metadataSources) {
    for (const step of asArray(source)) {
      if (!step?.stepId || metadataByStepId.has(step.stepId)) continue;
      metadataByStepId.set(step.stepId, step);
    }
  }
  return asArray(reports).map((report) => normalizeStep(report, metadataByStepId.get(report.stepId)));
}

function normalizeStep(step, metadata = {}) {
  const stdout = firstDefined(step.stdout, step.output, metadata.stdout, metadata.output, null);
  return {
    id: firstDefined(step.stepId, metadata.stepId, '-'),
    sourceId: firstDefined(step.sourceId, metadata.sourceId, null),
    order: firstDefined(step.order, metadata.order, null),
    title: firstDefined(step.title, metadata.title, step.stepId, metadata.stepId, 'step'),
    target: firstDefined(step.target, metadata.target, '-'),
    status: firstDefined(step.status, metadata.status, null),
    requiresRoot: firstDefined(step.requiresRoot, metadata.requiresRoot, metadata.requiresApproval, null),
    command: firstDefined(step.command, metadata.command, null),
    exitCode: firstDefined(step.exitCode, metadata.exitCode, null),
    stdout,
    stderr: firstDefined(step.stderr, step.error, metadata.stderr, metadata.error, null),
    startedAt: firstDefined(step.startedAt, metadata.startedAt, null),
    finishedAt: firstDefined(step.finishedAt, metadata.finishedAt, null),
    attempt: firstDefined(step.attempt, metadata.attempt, null),
    evidence: parseStepEvidence(stdout)
  };
}

function renderEvidenceDrawer(evidence) {
  const { entry, object, steps, summary, awxSummary } = evidence;
  evidenceKind.textContent = entry.kind;
  evidenceTitle.textContent = entry.title;
  evidenceMeta.textContent = `${objectId(object, entry.kind)} / ${entry.status} / ${formatTime(entry.at)}`;
  evidenceSummary.innerHTML = `${renderEvidenceSummary(summary)}${renderAwxSummaryPanel(awxSummary, 'evidence')}`;
  evidenceSteps.innerHTML = renderEvidenceSteps(steps);
  evidenceJson.textContent = formatJson(object);
}

function renderEvidenceSummary(fields) {
  return fields.map(([label, value]) => `
    <div>
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(formatSummaryValue(value))}</strong>
    </div>
  `).join('');
}

function renderAwxSummaryPanel(summary, variant = 'setup') {
  if (!summary) return '';
  const facts = [
    ['Job', summary.awxJobId ? `#${summary.awxJobId}` : '-'],
    ['AWX Status', summary.awxJobStatus || '-'],
    ['Launch', summary.status || '-'],
    ['Events', summary.eventsCaptured ? `${summary.eventsCount || 0} captured` : `${summary.eventsCount || 0}`],
    ['Report', summary.reportId || '-'],
    ['Template', summary.jobTemplateId || '-']
  ];
  return `
    <section class="awx-summary-panel" data-variant="${escapeHtml(variant)}" data-status="${escapeHtml(normalizeStageStatus(summary.status || summary.awxJobStatus))}">
      <div class="awx-summary-head">
        <span>AWX Job</span>
        <strong>${escapeHtml(summary.awxJobId ? `#${summary.awxJobId}` : summary.awxJobStatus || 'pending')}</strong>
      </div>
      <div class="awx-summary-grid">
        ${facts.map(([label, value]) => `
          <div>
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(formatSummaryValue(value))}</strong>
          </div>
        `).join('')}
      </div>
      ${summary.nextActions?.length ? `<p>${summary.nextActions.map(escapeHtml).join(' / ')}</p>` : ''}
    </section>
  `;
}

function renderEvidenceSteps(steps) {
  if (!steps.length) {
    return '<div class="empty-state">No step evidence</div>';
  }
  return `
    <div class="evidence-step-count">${steps.length} steps</div>
    <div class="evidence-step-list">
      ${steps.map(renderEvidenceStep).join('')}
    </div>
  `;
}

function renderEvidenceStep(step) {
  return `
    <article class="evidence-step">
      <div class="evidence-step-head">
        <strong>${escapeHtml(step.order ? `${step.order}. ${step.title}` : step.title)}</strong>
        ${step.status ? `<span class="step-status" data-status="${escapeHtml(step.status)}">${escapeHtml(step.status)}</span>` : ''}
      </div>
      <dl class="evidence-step-grid">
        <div><dt>step</dt><dd>${escapeHtml(step.id)}</dd></div>
        <div><dt>target</dt><dd>${escapeHtml(step.target)}</dd></div>
        <div><dt>requiresRoot</dt><dd>${escapeHtml(formatBoolean(step.requiresRoot))}</dd></div>
        <div><dt>exitCode</dt><dd>${escapeHtml(formatStepValue(step.exitCode))}</dd></div>
        <div><dt>attempt</dt><dd>${escapeHtml(formatStepValue(step.attempt))}</dd></div>
        <div><dt>startedAt</dt><dd>${escapeHtml(formatTime(step.startedAt))}</dd></div>
        <div><dt>finishedAt</dt><dd>${escapeHtml(formatTime(step.finishedAt))}</dd></div>
      </dl>
      <div class="evidence-command">
        <span>command</span>
        <code>${escapeHtml(formatStepValue(step.command))}</code>
      </div>
      ${renderStepEvidenceInsight(step.evidence)}
      <div class="evidence-output-grid">
        <div>
          <span>stdout</span>
          <pre>${escapeHtml(formatStepValue(step.stdout))}</pre>
        </div>
        <div>
          <span>stderr</span>
          <pre>${escapeHtml(formatStepValue(step.stderr))}</pre>
        </div>
      </div>
    </article>
  `;
}

function renderStepEvidenceInsight(evidence) {
  if (!evidence || typeof evidence !== 'object' || !evidence.mode) return '';
  const artifacts = asArray(evidence.artifactReferences);
  const planOnly = evidence.planOnly || {};
  const sshProfile = evidence.sshProfile || {};
  const transport = evidence.transport || {};
  const artifactRows = artifacts.slice(0, 4).map((artifact) => `
    <li>
      <span>${escapeHtml(artifact.ref || artifact.module?.moduleId || 'artifact')}</span>
      <strong>${escapeHtml(artifactEvidenceStatus(artifact))}</strong>
      <small>${escapeHtml(artifact.module?.targetPath || artifact.path || '-')}</small>
    </li>
  `).join('');
  const hiddenArtifactCount = Math.max(0, artifacts.length - 4);
  return `
    <section class="evidence-insight" data-mode="${escapeHtml(evidence.mode)}">
      <div class="evidence-insight-head">
        <strong>${escapeHtml(evidence.mode)}</strong>
        <span>${escapeHtml(evidence.execution || '-')} / ${escapeHtml(evidence.boundary || '-')}</span>
      </div>
      <div class="evidence-insight-grid">
        <div><span>commandExecuted</span><strong>${escapeHtml(formatBoolean(planOnly.commandExecuted))}</strong></div>
        <div><span>remoteMutation</span><strong>${escapeHtml(formatBoolean(planOnly.remoteMutation))}</strong></div>
        <div><span>repositoryRootSynced</span><strong>${escapeHtml(formatBoolean(transport.repositoryRootSynced))}</strong></div>
        <div><span>artifactSha</span><strong>${escapeHtml(artifactCheckSummary(artifacts))}</strong></div>
        <div><span>sshProfile</span><strong>${escapeHtml(sshProfile.profileId || sshProfile.managedProfileId || sshProfile.source || '-')}</strong></div>
        <div><span>identity</span><strong>${escapeHtml(formatBoolean(sshProfile.identityFileExists))}</strong></div>
        <div><span>knownHosts</span><strong>${escapeHtml(formatBoolean(sshProfile.knownHostsFileExists))}</strong></div>
        <div><span>sshConfig</span><strong>${escapeHtml(formatBoolean(sshProfile.sshConfigFileExists))}</strong></div>
        <div><span>strictHostKey</span><strong>${escapeHtml(formatStepValue(sshProfile.strictHostKeyChecking))}</strong></div>
      </div>
      ${evidence.effectiveCommand ? `
        <div class="evidence-effective-command">
          <span>effectiveCommand</span>
          <code>${escapeHtml(evidence.effectiveCommand)}</code>
        </div>
      ` : ''}
      ${artifacts.length ? `
        <ul class="evidence-artifacts">
          ${artifactRows}
          ${hiddenArtifactCount ? `<li><span>more</span><strong>${hiddenArtifactCount}</strong><small>-</small></li>` : ''}
        </ul>
      ` : ''}
    </section>
  `;
}

function evidenceSummaryFields(object, entry, steps = []) {
  return [
    ['id', objectId(object, entry.kind)],
    ['parent', entry.parentId],
    ['status', object.status],
    ['siteId', object.siteId],
    ['environment', object.environment],
    ['mode', object.mode ?? object.action ?? object.contractVersion],
    ['worker', object.workerId ?? object.worker?.workerId],
    ['message', object.message],
    ['createdBy', object.createdBy],
    ['createdAt', object.createdAt],
    ['startedAt', object.startedAt],
    ['finishedAt', object.finishedAt ?? object.updatedAt],
    ...workerReportEvidenceSummary(entry.kind, steps),
    ['warnings', asArray(object.warnings).join(' / ')],
    ['nextActions', asArray(object.nextActions).join(' / ')]
  ].filter(([, value]) => value !== undefined && value !== null && value !== '');
}

function workerReportEvidenceSummary(kind, steps) {
  if (kind !== 'worker-report') return [];
  const evidences = asArray(steps).map((step) => step.evidence).filter(Boolean);
  if (!evidences.length) return [];
  const artifacts = evidences.flatMap((evidence) => asArray(evidence.artifactReferences));
  const artifactCounts = artifactCheckCounts(artifacts);
  const commandExecutedValues = evidences
    .map((evidence) => firstDefined(evidence.planOnly?.commandExecuted, evidence.fakeTransport?.commandExecuted))
    .filter((value) => value !== undefined && value !== null);
  const remoteMutationValues = evidences
    .map((evidence) => firstDefined(evidence.planOnly?.remoteMutation, evidence.fakeTransport?.remoteMutation))
    .filter((value) => value !== undefined && value !== null);
  const repositoryRootValues = evidences
    .map((evidence) => evidence.transport?.repositoryRootSynced)
    .filter((value) => value !== undefined && value !== null);
  return [
    ...workerReportFirstFailureSummary(steps),
    ['evidenceMode', uniqueText(evidences.map((evidence) => evidence.mode)).join(' / ')],
    ['execution', uniqueText(evidences.map((evidence) => evidence.execution)).join(' / ')],
    ['boundary', uniqueText(evidences.map((evidence) => evidence.boundary)).join(' / ')],
    ['commandExecuted', summarizeBooleanValues(commandExecutedValues)],
    ['remoteMutation', summarizeBooleanValues(remoteMutationValues)],
    ['repositoryRootSynced', summarizeBooleanValues(repositoryRootValues)],
    ['artifactSha', artifactCounts.total ? `${artifactCounts.passed}/${artifactCounts.total}` : null],
    ['sshProfiles', uniqueText(evidences.map((evidence) => {
      const profile = evidence.sshProfile || {};
      return profile.profileId || profile.managedProfileId || profile.source;
    })).join(' / ')],
    ['effectiveCommands', evidences.filter((evidence) => evidence.effectiveCommand).length]
  ];
}

function workerReportFirstFailureSummary(steps) {
  const failed = asArray(steps).find((step) => step.status === 'failed')
    ?? asArray(steps).find((step) => step.status === 'blocked' && !derivedBlockedStep(step));
  if (!failed) return [];
  const phase = failed.evidence?.phaseId || failed.sourceId || failed.id || 'step';
  const message = compactStepMessage(
    failed.stderr
      || failed.evidence?.executionResult?.stderr
      || failed.evidence?.executionResult?.stdout
      || failed.evidence?.gateFailures?.join?.('; ')
      || 'worker step failed'
  );
  return [
    ['firstFailure', `${failed.id} / ${phase}`],
    ['failureMessage', message]
  ];
}

function derivedBlockedStep(step) {
  const stderr = String(step?.stderr || '').toLowerCase();
  return stderr.includes('stopped after previous step failed');
}

function compactStepMessage(value) {
  return String(value || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join(' / ')
    .slice(0, 360);
}

function awxSummaryForEvidence(object, steps) {
  const fromSteps = asArray(steps)
    .map((step) => awxSummaryFromEvidence(step.evidence))
    .find(Boolean);
  if (fromSteps) {
    return {
      ...fromSteps,
      reportId: fromSteps.reportId || object?.reportId || null
    };
  }
  return awxSummaryFromLaunch(object?.awxLaunch || object?.awx);
}

function latestAwxSummaryFromPipeline(pipeline) {
  const reports = asArray(pipeline?.workerReports).slice().sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
  for (const report of reports) {
    const steps = enrichStepReports(report.stepReports);
    const summary = awxSummaryForEvidence(report, steps);
    if (summary) return summary;
  }
  return null;
}

function awxSummaryFromEvidence(evidence) {
  if (!evidence || typeof evidence !== 'object') return null;
  const launch = evidence.awx?.launch || evidence.awx;
  return awxSummaryFromLaunch(launch);
}

function awxSummaryFromPayload(payload) {
  const summary = awxSummaryFromLaunch(payload?.awxLaunch);
  if (!summary) return null;
  return {
    ...summary,
    reportId: summary.reportId || payload?.report?.reportId || null
  };
}

function awxSummaryFromLaunch(launch) {
  if (!launch || typeof launch !== 'object') return null;
  if (!('awxJobId' in launch) && !('awxJobStatus' in launch) && launch.provider !== 'awx-api') return null;
  const events = launch.events || {};
  return {
    status: launch.status || null,
    execution: launch.execution || null,
    boundary: launch.boundary || null,
    awxJobId: launch.awxJobId || null,
    awxJobStatus: launch.awxJobStatus || null,
    jobTemplateId: launch.jobTemplateId || null,
    reportId: launch.reportId || null,
    eventsCount: Number(events.count || 0),
    eventsCaptured: events.captured === true,
    nextActions: asArray(launch.nextActions)
  };
}

function objectId(object, kind) {
  if (kind === 'plan') return object.planId;
  if (kind === 'execution') return object.runId;
  if (kind === 'runner-session') return object.sessionId;
  if (kind === 'worker-job') return object.jobId;
  if (kind === 'worker-report') return object.reportId;
  if (kind === 'rollback-execution') return object.rollbackExecutionId;
  if (kind === 'rollback-report') return object.rollbackReportId;
  return '-';
}

function findById(items, key, value) {
  return asArray(items).find((item) => item?.[key] === value) ?? null;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function parseStepEvidence(value) {
  if (typeof value !== 'string' || !value.trim().startsWith('{')) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function artifactEvidenceStatus(artifact) {
  const manifest = artifact?.manifest?.sha256Status || '-';
  const module = artifact?.module?.sha256Status || '-';
  return `manifest:${manifest} module:${module}`;
}

function artifactCheckSummary(artifacts) {
  const counts = artifactCheckCounts(artifacts);
  if (!counts.total) return '-';
  return `${counts.passed}/${counts.total}`;
}

function artifactCheckCounts(artifacts) {
  const items = asArray(artifacts);
  return {
    total: items.length,
    passed: items.filter((artifact) => artifact?.manifest?.sha256Status === 'passed'
      && artifact?.module?.sha256Status === 'passed').length
  };
}

function uniqueText(values) {
  return Array.from(new Set(values
    .map((value) => typeof value === 'string' ? value.trim() : '')
    .filter(Boolean)));
}

function summarizeBooleanValues(values) {
  if (!values.length) return null;
  const normalized = values.map((value) => value === true);
  const hasTrue = normalized.some(Boolean);
  const hasFalse = normalized.some((value) => !value);
  if (hasTrue && hasFalse) return 'mixed';
  return hasTrue ? 'yes' : 'no';
}

function formatSummaryValue(value) {
  if (Array.isArray(value)) return value.join(' / ');
  if (typeof value === 'object' && value !== null) return formatJson(value);
  return String(value);
}

function formatBoolean(value) {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return '-';
}

function formatStepValue(value) {
  if (value === undefined || value === null || value === '') return '-';
  return String(value);
}

function blankToNull(value) {
  const text = String(value ?? '').trim();
  return text || null;
}

function positiveNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : null;
}

function renderPipelineActions(actions) {
  state.currentActions = actions;
  if (!actions.length) {
    pipelineActions.innerHTML = '<div class="empty-state">No gated actions</div>';
    return;
  }
  const selected = state.selectedAction;
  const nextAction = preferredNextAction(actions);
  const feedback = state.actionFeedback && state.actionFeedback.planId === state.selectedPlanId
    ? renderActionFeedback(state.actionFeedback)
    : '';
  pipelineActions.innerHTML = `
    <details class="advanced-actions" ${selected || feedback ? 'open' : ''}>
      <summary>
        <span>Advanced audit actions</span>
        <strong>${actions.filter((action) => action.allowed).length}/${actions.length}</strong>
      </summary>
      ${renderNextGate(nextAction)}
      <div class="action-grid">
        ${actions.map((action, index) => `
          <button
            class="admin-action ${action.allowed ? 'is-allowed' : 'is-locked'} ${selected && sameAction(action, selected) ? 'is-selected' : ''} ${nextAction && sameAction(action, nextAction) ? 'is-recommended' : ''}"
            type="button"
            title="${escapeHtml(action.reason)}"
            data-action-index="${index}"
            data-action-id="${escapeHtml(action.actionId)}"
            ${action.allowed ? '' : 'disabled'}
          >
            <span class="action-main">
              <strong>${escapeHtml(action.label)}</strong>
              <span class="risk-chip" data-risk="${escapeHtml(action.risk)}">${escapeHtml(action.risk)}</span>
            </span>
            <span class="action-path">${escapeHtml(action.method)} ${escapeHtml(action.path)}</span>
            <span class="action-meta">${escapeHtml(action.gate)} / ${escapeHtml(action.reason)}</span>
          </button>
        `).join('')}
      </div>
      ${feedback}
      ${selected ? renderActionConfirm(selected) : ''}
    </details>
  `;
  for (const button of pipelineActions.querySelectorAll('.admin-action')) {
    button.addEventListener('click', () => {
      const action = actions[Number(button.dataset.actionIndex)];
      if (!action || !action.allowed) return;
      selectPipelineAction(action);
      state.actionFeedback = null;
      renderPipelineActions(actions);
      renderInspector();
    });
  }
  const nextButton = pipelineActions.querySelector('[data-action-next]');
  if (nextButton) {
    nextButton.addEventListener('click', () => {
      if (!nextAction?.allowed) return;
      selectPipelineAction(nextAction);
      state.actionFeedback = null;
      renderPipelineActions(actions);
      renderInspector();
    });
  }
  const cancelButton = pipelineActions.querySelector('[data-action-cancel]');
  if (cancelButton) {
    cancelButton.addEventListener('click', () => {
      state.selectedAction = null;
      state.selectedActionBody = null;
      renderPipelineActions(actions);
      renderInspector();
    });
  }
  const executeButton = pipelineActions.querySelector('[data-action-execute]');
  if (executeButton) {
    const refreshExecuteState = () => {
      const checks = Array.from(pipelineActions.querySelectorAll('[data-confirm-field]'));
      const bodyInput = pipelineActions.querySelector('[data-action-body]');
      executeButton.disabled = state.actionBusy
        || checks.some((input) => !input.checked)
        || !isActionBodyExecutable(bodyInput?.value || '');
    };
    const bodyInput = pipelineActions.querySelector('[data-action-body]');
    if (bodyInput) {
      bodyInput.addEventListener('input', () => {
        state.selectedActionBody = bodyInput.value;
        syncDomesticPeerDraftFromBodyText(bodyInput.value);
        syncAwxActionDraftFromBodyText(bodyInput.value);
        refreshExecuteState();
      });
    }
    for (const input of pipelineActions.querySelectorAll('[data-home-peer-field]')) {
      input.addEventListener('input', () => {
        syncHomePeerField(input);
        updateSelectedActionBodyFromHomePeer();
        refreshExecuteState();
      });
      input.addEventListener('change', () => {
        syncHomePeerField(input);
        updateSelectedActionBodyFromHomePeer();
        refreshExecuteState();
      });
    }
    for (const input of pipelineActions.querySelectorAll('[data-awx-action-field]')) {
      input.addEventListener('input', () => {
        syncAwxActionField(input);
        updateSelectedActionBodyFromAwxDraft();
        refreshExecuteState();
      });
      input.addEventListener('change', () => {
        syncAwxActionField(input);
        updateSelectedActionBodyFromAwxDraft();
        refreshExecuteState();
      });
    }
    for (const checkbox of pipelineActions.querySelectorAll('[data-confirm-field]')) {
      checkbox.addEventListener('change', refreshExecuteState);
    }
    executeButton.addEventListener('click', () => {
      void executeSelectedAction();
    });
    refreshExecuteState();
  }
}

function renderActionFeedback(feedback) {
  return `
    <div class="action-feedback" data-kind="${escapeHtml(feedback.kind)}">
      <strong>${escapeHtml(feedback.message)}</strong>
      ${renderAwxSummaryPanel(feedback.awxSummary, 'action')}
      ${feedback.detail ? `<pre>${escapeHtml(feedback.detail)}</pre>` : ''}
    </div>
  `;
}

function renderSetupGuidance(pipeline, actions) {
  if (!setupGuide) return;
  const summary = pipeline?.summary || null;
  const nextAction = preferredNextAction(actions || []);
  if (!summary) {
    renderSelectedSiteSetupGuidance();
    return;
  }
  if (summary.kind === 'domestic' && isFailedOrRollbackPipeline(summary)) {
    renderDomesticHistorySetupGuidance(pipeline);
    return;
  }
  const needsDomesticPlan = setupNeedsDomesticPlan(pipeline);
  const actionText = nextAction ? setupActionGuidanceText(pipeline, nextAction) : '当前没有可执行 gate。可以刷新或查看 Evidence History。';
  const runState = setupRunViewState(nextAction);
  const serviceVipHint = launcherServiceVipSetupHintForSummary(summary);
  const primaryReady = needsDomesticPlan
    ? Boolean(selectedSshProfileId()) && !state.sshPlanBusy
    : Boolean(nextAction?.allowed && !state.actionBusy && !state.setupRun.active);
  const primaryLabel = needsDomesticPlan
    ? (state.sshPlanBusy ? 'Creating' : 'Create Plan')
    : runState.buttonLabel;
  const setupTitle = needsDomesticPlan
    ? `${summary.siteId}: Create Plan`
    : runState.title || setupHeadline(summary, nextAction);
  setupGuide.innerHTML = `
    <section class="setup-guide-card" data-ready="${primaryReady ? 'true' : 'false'}">
      <div>
        <span class="site-kind">Setup Assistant</span>
        <strong>${escapeHtml(setupTitle)}</strong>
        <p>${escapeHtml(runState.message || actionText)}</p>
        ${serviceVipHint ? `
          <p class="profile-feedback" data-kind="warning">
            ${escapeHtml(serviceVipHint.displayName)} waits for Domestic relay apply: service VIP ${escapeHtml(serviceVipHint.serviceVip || '-')} / productRelayCidrs ${escapeHtml(serviceVipHint.productRelayCidrs || serviceVipHint.expectedProductRelayCidrs || '-')}.
          </p>
        ` : ''}
        ${renderSetupActionChain(pipeline, nextAction)}
        ${renderSetupRunProgress()}
        ${renderAwxSummaryPanel(setupAwxSummary(), 'setup')}
      </div>
      <div class="setup-guide-actions">
        <button class="primary-button" type="button" ${needsDomesticPlan ? 'data-setup-create-plan' : 'data-setup-continue'} ${primaryReady ? '' : 'disabled'}>
          ${escapeHtml(primaryLabel)}
        </button>
        ${state.setupRun.active ? '<button class="secondary-button" type="button" data-setup-stop>Stop</button>' : ''}
        <button class="secondary-button" type="button" data-setup-refresh>Refresh</button>
      </div>
    </section>
  `;
  const createPlanButton = setupGuide.querySelector('[data-setup-create-plan]');
  if (createPlanButton) {
    createPlanButton.addEventListener('click', () => {
      void createPlanFromSshProfile();
    });
  }
  const continueButton = setupGuide.querySelector('[data-setup-continue]');
  if (continueButton && nextAction) {
    continueButton.addEventListener('click', () => {
      void startSetupRun();
    });
  }
  const stopButton = setupGuide.querySelector('[data-setup-stop]');
  if (stopButton) {
    stopButton.addEventListener('click', () => {
      stopSetupRun('Stopped by operator.');
    });
  }
  const refreshButton = setupGuide.querySelector('[data-setup-refresh]');
  if (refreshButton) refreshButton.addEventListener('click', () => void refreshAdmin());
}

function renderDomesticHistorySetupGuidance(pipeline) {
  const summary = pipeline?.summary || {};
  const profile = inspectorSshProfile('domestic', summary.siteId);
  const canCreatePlan = Boolean(profile?.profileId || selectedSshProfileId()) && !state.sshPlanBusy;
  const recommended = recommendedPipelineForSite(summary.siteId, 'domestic');
  const canOpenRecommended = recommended?.planId && recommended.planId !== summary.planId && !isFailedOrRollbackPipeline(recommended);
  setupGuide.innerHTML = `
    <section class="setup-guide-card domestic-history-guide" data-ready="${canCreatePlan || canOpenRecommended ? 'true' : 'false'}">
      <div>
        <span class="site-kind">Setup Assistant</span>
        <strong>${escapeHtml(summary.siteId)}: start a clean Domestic WG 2.0 plan</strong>
        <p>当前选中的是 ${escapeHtml(summary.health)} / ${escapeHtml(summary.currentStage)} 历史执行，不是继续部署入口。新的 2.0 plan 会先 Materialize Domestic WG，然后通过 Remote SSH 执行 install/sync；activate 阶段保留 hdo-home/hdo-internal 和 100.* 旧网段，V1 清理由 manage.sh 显式执行。</p>
        <ol class="setup-next-chain" aria-label="Domestic setup chain">
          ${['SSH Profile', 'New 2.0 Plan', 'WG Secret', 'Preflight', 'Apply', 'Remote SSH', 'Install / Sync'].map((step, index) => `
            <li data-current="${index === 1 ? 'true' : 'false'}">${escapeHtml(step)}</li>
          `).join('')}
        </ol>
      </div>
      <div class="setup-guide-actions">
        ${canOpenRecommended ? '<button class="secondary-button" type="button" data-setup-open-recommended>Open Recommended</button>' : ''}
        <button class="primary-button" type="button" data-setup-create-plan ${canCreatePlan ? '' : 'disabled'}>${state.sshPlanBusy ? 'Creating' : 'New 2.0 Plan'}</button>
        <button class="secondary-button" type="button" data-setup-site-open-ssh>SSH Access</button>
        <button class="secondary-button" type="button" data-setup-refresh>Refresh</button>
      </div>
    </section>
  `;
  const openRecommended = setupGuide.querySelector('[data-setup-open-recommended]');
  if (openRecommended && recommended?.planId) {
    openRecommended.addEventListener('click', () => {
      state.selectedSiteId = recommended.siteId || summary.siteId;
      void refreshPipelineDetail(recommended.planId);
    });
  }
  const createPlanButton = setupGuide.querySelector('[data-setup-create-plan]');
  if (createPlanButton) {
    createPlanButton.addEventListener('click', () => {
      syncSshProfileFormToSelectedSite(summary.siteId, 'domestic');
      void createPlanFromSshProfile();
    });
  }
  const openSsh = setupGuide.querySelector('[data-setup-site-open-ssh]');
  if (openSsh) {
    openSsh.addEventListener('click', () => {
      syncSshProfileFormToSelectedSite(summary.siteId, 'domestic');
      focusSshProfileForSite({ siteId: summary.siteId, kind: 'domestic' });
    });
  }
  const refreshButton = setupGuide.querySelector('[data-setup-refresh]');
  if (refreshButton) refreshButton.addEventListener('click', () => void refreshAdmin());
}

function recommendedPipelineForSite(siteId, kind) {
  const sites = deploymentSites(state.dashboard?.siteSlotPipelines || [], kind);
  return sites.find((site) => site.siteId === siteId)?.activePipeline || null;
}

function renderSelectedSiteSetupGuidance() {
  const site = state.deploymentKind === 'oversea' ? selectedOverseaSite() : null;
  if (!site) {
    setupGuide.innerHTML = `
      <section class="setup-guide-card">
        <span class="site-kind">Setup Assistant</span>
        <strong>Select a site to continue</strong>
        <p>选择一个 Oversea 或 Domestic slot 后，这里会显示下一步建议动作。</p>
      </section>
    `;
    return;
  }
  const profile = inspectorSshProfile(site.kind || state.deploymentKind, site.siteId);
  const profileReady = Boolean(profile?.profileId && profile?.identityFile);
  const hostPeer = sameHostPeerProfile(site);
  const title = selectedSiteSetupTitle(site, profile, profileReady);
  const message = selectedSiteSetupMessage(site, profile, profileReady, hostPeer);
  const canShadowSetup = site.kind === 'oversea' && profileReady && !state.sshShadowBusy;
  setupGuide.innerHTML = `
    <section class="setup-guide-card" data-ready="${canShadowSetup ? 'true' : 'false'}">
      <div>
        <span class="site-kind">Setup Assistant</span>
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(message)}</p>
      </div>
      <div class="setup-guide-actions">
        ${canShadowSetup ? `
          <button class="primary-button" type="button" data-setup-site-shadow>
            ${state.sshShadowBusy ? 'Setting up' : 'Shadow Setup'}
          </button>
          <button class="secondary-button" type="button" data-setup-site-open-ssh>Edit SSH</button>
        ` : `
          <button class="primary-button" type="button" data-setup-site-open-ssh>Open SSH Access</button>
        `}
        <button class="secondary-button" type="button" data-setup-refresh>Refresh</button>
      </div>
    </section>
  `;
  const openSsh = setupGuide.querySelector('[data-setup-site-open-ssh]');
  if (openSsh) {
    openSsh.addEventListener('click', () => {
      focusSshProfileForSite(site);
    });
  }
  const shadowSetup = setupGuide.querySelector('[data-setup-site-shadow]');
  if (shadowSetup) {
    shadowSetup.addEventListener('click', () => {
      focusSshProfileForSite(site);
      void runOverseaShadowSetupFromSshProfile();
    });
  }
  const refreshButton = setupGuide.querySelector('[data-setup-refresh]');
  if (refreshButton) refreshButton.addEventListener('click', () => void refreshAdmin());
}

function selectedSiteSetupTitle(site, profile, profileReady) {
  if (!profile?.profileId) return `${site.siteId}: Save SSH Profile`;
  if (!profileReady) return `${site.siteId}: Complete SSH Access`;
  return `${site.siteId}: Shadow Setup`;
}

function selectedSiteSetupMessage(site, profile, profileReady, hostPeer) {
  if (!profile?.profileId) {
    return '先保存 SSH Profile，Internal 才能把该 Oversea 作为独立 siteId 管理。';
  }
  if (!profileReady) {
    return hostPeer
      ? `这个 host 已有 ${hostPeer.siteId} 的 SSH 凭据，可复用路径后保存，再继续 Shadow Setup。`
      : '该 profile 缺少 Internal-managed identity file。可以 Bootstrap Key，或填入已有 key/known_hosts 后保存。';
  }
  // 这里以前把 siteId 写死成 oversea-s1，换站点时提示会指向别的节点。
  return `SSH 凭据已就绪，可以生成 ${site?.siteId || '该 Oversea'} 自己的 plan、runner、AWX worker job 和 evidence。`;
}

function setupRunViewState(nextAction) {
  if (state.setupRun.active) {
    return {
      title: 'Setup is running',
      message: state.setupRun.message || '正在执行低风险 gate，并同步最新 pipeline 状态。',
      buttonLabel: 'Running...'
    };
  }
  if (state.setupRun.status === 'waiting-confirm') {
    return {
      title: 'Review required before continuing',
      message: state.setupRun.message || '下一步需要人工确认，已展开审计动作。',
      buttonLabel: nextAction ? recommendedButtonLabel(nextAction) : 'Review'
    };
  }
  if (state.setupRun.status === 'failed') {
    return {
      title: 'Setup stopped on an error',
      message: state.setupRun.message || '请查看下方 action feedback 或 Evidence 后继续。',
      buttonLabel: nextAction ? recommendedButtonLabel(nextAction) : 'Retry'
    };
  }
  if (state.setupRun.status === 'complete') {
    return {
      title: 'Setup step completed',
      message: state.setupRun.message || '当前步骤已完成，Evidence 已同步。',
      buttonLabel: nextAction ? recommendedButtonLabel(nextAction) : 'Done'
    };
  }
  if (state.setupRun.status === 'waiting' || state.setupRun.status === 'blocked') {
    return {
      title: 'Ready for operator review',
      message: state.setupRun.message || '流水线已停在下一道 gate。',
      buttonLabel: nextAction ? recommendedButtonLabel(nextAction) : 'Review'
    };
  }
  return {
    title: '',
    message: '',
    buttonLabel: nextAction ? recommendedButtonLabel(nextAction) : 'No Action'
  };
}

function renderSetupRunProgress() {
  const steps = asArray(state.setupRun.steps).slice(-4);
  if (!steps.length && state.setupRun.status === 'idle') return '';
  const items = steps.map((step) => `
    <li data-status="${escapeHtml(step.status)}">
      <span>${escapeHtml(step.status)}</span>
      <strong>${escapeHtml(step.label)}</strong>
      <small>${escapeHtml(step.message || '')}</small>
    </li>
  `).join('');
  return `
    <ol class="setup-run-progress" data-status="${escapeHtml(state.setupRun.status)}">
      ${items || `<li data-status="${escapeHtml(state.setupRun.status)}"><span>${escapeHtml(state.setupRun.status)}</span><strong>${escapeHtml(state.setupRun.message || 'Waiting')}</strong><small></small></li>`}
    </ol>
  `;
}

function setupAwxSummary() {
  if (state.actionFeedback?.planId === state.selectedPlanId && state.actionFeedback.awxSummary) {
    return state.actionFeedback.awxSummary;
  }
  return latestAwxSummaryFromPipeline(state.currentPipeline);
}

function renderDashboardGuidance() {
  if (!dashboardGuidance) return;
  const dashboard = state.dashboard;
  if (!dashboard) {
    dashboardGuidance.innerHTML = `
      <section class="setup-guide-card">
        <span class="site-kind">Dashboard</span>
        <strong>Waiting for Internal</strong>
        <p>连接 18090 后，Dashboard 会汇总 Oversea、Domestic、Internal 和 Evidence 状态。</p>
      </section>
    `;
    return;
  }
  const oversea = deploymentSites(dashboard.siteSlotPipelines || [], 'oversea')[0]?.activePipeline || null;
  const domestic = deploymentSites(dashboard.siteSlotPipelines || [], 'domestic')[0]?.activePipeline || null;
  const overseaAction = preferredNextAction(asArray(oversea?.actionHints));
  const domesticAction = preferredNextAction(asArray(domestic?.actionHints));
  dashboardGuidance.innerHTML = `
    <section class="setup-guide-card dashboard-guide">
      <div>
        <span class="site-kind">Dashboard</span>
        <strong>Choose a lane, then press Continue Setup</strong>
        <p>Oversea 负责接入栈，Domestic 负责 WG relay。每条 lane 都会提示下一步 gate。</p>
      </div>
      <div class="dashboard-lanes">
        ${renderDashboardLane('oversea', oversea, overseaAction)}
        ${renderDashboardLane('domestic', domestic, domesticAction)}
      </div>
    </section>
    ${renderLauncherFoundationCard()}
  `;
  for (const button of dashboardGuidance.querySelectorAll('[data-dashboard-lane]')) {
    button.addEventListener('click', () => {
      state.adminSection = 'deployment';
      state.deploymentKind = button.dataset.dashboardLane === 'domestic' ? 'domestic' : 'oversea';
      const active = activePipelineForCurrentDeployment(state.dashboard?.siteSlotPipelines || []);
      state.selectedPlanId = active?.planId || null;
      state.selectedSiteId = active?.siteId || state.selectedSiteId;
      renderAdminShell();
      renderAdminDashboard(state.dashboard);
      if (state.selectedPlanId) void refreshPipelineDetail(state.selectedPlanId);
    });
  }
}

function renderDashboardLane(kind, pipeline, action) {
  const label = kind === 'domestic' ? 'Domestic' : 'Oversea';
  return `
    <button class="dashboard-lane" type="button" data-dashboard-lane="${escapeHtml(kind)}">
      <strong>${escapeHtml(label)}</strong>
      <span>${escapeHtml(pipeline?.siteId || `${kind}-main`)}</span>
      <small>${escapeHtml(action?.label || pipeline?.latestStatus || 'open lane')}</small>
    </button>
  `;
}

async function runRecommendedAction(action) {
  if (!action?.allowed || state.actionBusy) return;
  selectPipelineAction(action);
  state.actionFeedback = null;
  renderSetupGuidance(state.currentPipeline, state.currentActions);
  renderPipelineActions(state.currentActions);
  renderInspector();
  const requiresConfirm = asArray(action.confirmFields).length > 0 || action.risk === 'high';
  if (requiresConfirm) {
    pipelineActions.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  await executeSelectedAction();
}

async function startSetupRun() {
  if (state.setupRun.active || state.actionBusy) return;
  state.setupRun = {
    active: true,
    status: 'running',
    message: 'Starting setup flow...',
    steps: []
  };
  await continueSetupRun();
}

function stopSetupRun(message, status = 'stopped') {
  setupMonitorToken += 1;
  state.setupRun.active = false;
  state.setupRun.status = status;
  state.setupRun.message = message;
  renderSetupGuidance(state.currentPipeline, state.currentActions);
  renderPipelineActions(state.currentActions);
  renderInspector();
}

function clearSetupRun(message = '', status = 'idle') {
  setupMonitorToken += 1;
  state.setupRun = {
    active: false,
    status,
    message,
    steps: []
  };
}

async function monitorPipelineProgress({ planId, reason, maxTicks = 12, intervalMs = 2500 }) {
  if (!planId) return;
  const token = ++setupMonitorToken;
  state.setupRun = {
    active: true,
    status: 'monitoring',
    message: reason || 'Monitoring worker progress...',
    steps: asArray(state.setupRun.steps)
  };
  pushSetupRunStep({ actionId: 'pipeline.monitor', path: planId, label: 'Monitor Pipeline' }, 'running', state.setupRun.message);
  renderSetupGuidance(state.currentPipeline, state.currentActions);
  renderPipelineActions(state.currentActions);
  renderInspector();

  for (let tick = 0; tick < maxTicks; tick += 1) {
    if (token !== setupMonitorToken) return;
    await delay(tick === 0 ? 900 : intervalMs);
    if (token !== setupMonitorToken) return;
    const pipeline = await refreshPipelineDetail(planId);
    if (!pipeline) {
      finishSetupMonitor(token, 'failed', 'Failed to refresh pipeline status.');
      return;
    }
    const observation = setupPipelineObservation(pipeline);
    state.setupRun.message = observation.message;
    replaceLatestSetupRunStep('pipeline.monitor', observation.stepStatus, observation.message);
    renderSetupGuidance(state.currentPipeline, state.currentActions);
    if (observation.done) {
      finishSetupMonitor(token, observation.status, observation.message);
      return;
    }
  }
  finishSetupMonitor(token, 'waiting', 'Still waiting for worker/AWX result. Refresh to continue watching.');
}

function finishSetupMonitor(token, status, message) {
  if (token !== setupMonitorToken) return;
  state.setupRun.active = false;
  state.setupRun.status = status;
  state.setupRun.message = message;
  renderSetupGuidance(state.currentPipeline, state.currentActions);
  renderPipelineActions(state.currentActions);
  renderInspector();
}

function setupPipelineObservation(pipeline) {
  const summary = pipeline?.summary || {};
  const health = normalizeStageStatus(summary.health || summary.latestStatus);
  const running = pipelineHasRunningWork(pipeline);
  const nextAction = preferredNextAction(asArray(summary.actionHints));
  if (health === 'failed') {
    const failure = pipelineFailureSummaryObject(summary);
    return {
      done: true,
      status: 'failed',
      stepStatus: 'failed',
      message: failure
        ? `${summary.siteId || 'slot'} failed at ${failure.stepId || failure.phase || summary.currentStage || 'pipeline'}: ${failure.message || 'worker step failed'}`
        : `${summary.siteId || 'slot'} failed at ${summary.currentStage || 'pipeline'}.`
    };
  }
  if (health === 'blocked') {
    return {
      done: true,
      status: 'waiting-confirm',
      stepStatus: 'waiting',
      message: nextAction ? `${nextAction.label} is waiting for approval or operator input.` : 'Pipeline is blocked by a gate.'
    };
  }
  if (running) {
    return {
      done: false,
      status: 'monitoring',
      stepStatus: 'running',
      message: `${summary.currentStage || 'worker'} is ${summary.latestStatus || 'running'}...`
    };
  }
  if (health === 'passed') {
    return {
      done: true,
      status: 'complete',
      stepStatus: 'passed',
      message: `${summary.siteId || 'slot'} completed with evidence recorded.`
    };
  }
  return {
    done: true,
    status: 'waiting',
    stepStatus: 'waiting',
    message: nextAction ? `Ready for next gate: ${nextAction.label}.` : 'Pipeline is waiting for the next operator action.'
  };
}

function pipelineHasRunningWork(pipeline) {
  const runningStatuses = new Set(['queued', 'running']);
  return asArray(pipeline?.runnerSessions).some((session) => runningStatuses.has(session.status))
    || asArray(pipeline?.workerJobs).some((job) => runningStatuses.has(job.status))
    || asArray(pipeline?.workerReports).some((report) => runningStatuses.has(report.status))
    || runningStatuses.has(pipeline?.summary?.latestStatus);
}

function postActionMonitorReason(action, payload) {
  const awxLaunch = payload?.awxLaunch;
  if (awxLaunch) {
    const awxId = awxLaunch.awxJobId ? ` #${awxLaunch.awxJobId}` : '';
    return `Monitoring AWX job${awxId}: ${awxLaunch.awxJobStatus || awxLaunch.status || 'submitted'}.`;
  }
  const report = payload?.report;
  if (report?.status === 'running') return `Monitoring worker report ${report.reportId || ''}.`;
  const session = payload?.session;
  if (session && ['queued', 'running'].includes(session.status)) return `Monitoring ${session.mode || 'runner'} session.`;
  const job = payload?.job;
  if (job && ['ready', 'running'].includes(job.status)) return `Worker job ${job.jobId || ''} is ready for execution.`;
  if (String(action?.actionId || '').includes('awx')) return 'Monitoring AWX worker progress.';
  return '';
}

async function continueSetupRun() {
  const maxSteps = 8;
  const seen = new Set();
  for (let stepIndex = 0; stepIndex < maxSteps && state.setupRun.active; stepIndex += 1) {
    const action = preferredNextAction(state.currentActions);
    if (!action) {
      stopSetupRun('No remaining action gates for this slot.', 'complete');
      return;
    }
    if (!action.allowed) {
      stopSetupRun(action.reason || 'Next action is locked by policy.', 'blocked');
      return;
    }

    selectPipelineAction(action);
    const manualReason = setupManualStopReason(action);
    if (manualReason) {
      state.setupRun.active = false;
      state.setupRun.status = 'waiting-confirm';
      state.setupRun.message = manualReason;
      pushSetupRunStep(action, 'waiting', manualReason);
      renderSetupGuidance(state.currentPipeline, state.currentActions);
      renderPipelineActions(state.currentActions);
      renderInspector();
      pipelineActions.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const key = setupActionKey(action);
    if (seen.has(key)) {
      stopSetupRun('Pipeline state did not advance after refresh. Review evidence or retry after the worker reports back.', 'waiting');
      return;
    }
    seen.add(key);
    pushSetupRunStep(action, 'running', 'Executing low-risk gate.');
    state.setupRun.message = `${action.label} is running...`;
    renderSetupGuidance(state.currentPipeline, state.currentActions);
    renderPipelineActions(state.currentActions);
    renderInspector();

    const result = await executeSelectedAction({ openEvidence: false, monitor: false });
    if (!result?.ok) {
      replaceLatestSetupRunStep(action.actionId, 'failed', result?.error?.message || 'Action failed.');
      stopSetupRun(result?.error?.message || 'Action failed.', 'failed');
      return;
    }
    const blockedMessage = setupActionBlockedMessage(result.payload || {});
    if (blockedMessage) {
      replaceLatestSetupRunStep(action.actionId, 'blocked', blockedMessage);
      stopSetupRun(blockedMessage, 'blocked');
      return;
    }
    replaceLatestSetupRunStep(action.actionId, 'passed', summarizeActionPayload(action, result.payload || {}));
    state.setupRun.message = 'Refreshing pipeline state...';
    renderSetupGuidance(state.currentPipeline, state.currentActions);
    await delay(650);
  }
  if (state.setupRun.active) {
    stopSetupRun('Paused after several automatic steps. Review the latest gate before continuing.', 'waiting');
  }
}

function setupManualStopReason(action) {
  if (asArray(action.confirmFields).length > 0 || action.risk === 'high') {
    return `${action.label} requires approval before it can change remote state.`;
  }
  const body = formatJson(materializeActionBodyTemplate(action));
  if (!isActionBodyExecutable(body)) {
    return `${action.label} needs operator input before execution.`;
  }
  return '';
}

function setupActionBlockedMessage(payload) {
  if (payload?.workerExecution?.status === 'failed') {
    return payload.workerExecution.stderr
      ? `Remote SSH worker failed: ${String(payload.workerExecution.stderr).slice(0, 600)}`
      : 'Remote SSH worker failed. Review worker report evidence before retrying.';
  }
  const gateFailures = asArray(payload?.gate?.gateFailures);
  if (payload?.gate?.verdict === 'blocked') {
    return gateFailures.length
      ? `Remote SSH Gate blocked: ${gateFailures.join('; ')}`
      : 'Remote SSH Gate blocked. Review gate evidence before continuing.';
  }
  const internalPeerRuntime = payload?.internalServicePeerRuntimeStatus;
  if (internalPeerRuntime?.status && internalPeerRuntime.status !== 'passed') {
    const reasons = asArray(internalPeerRuntime.blockedReasons);
    return reasons.length
      ? `Internal service peer verification is ${internalPeerRuntime.status}: ${reasons.join('; ')}`
      : `Internal service peer verification is ${internalPeerRuntime.status}; no install or restart was performed.`;
  }
  const blockedResult = [
    payload?.readOnlyProbe,
    payload?.workerHandoff,
    payload?.remoteSshPlan,
    payload?.fakeTransport,
    payload?.domesticWgMaterialize,
    payload?.relayReadOnlyProbe,
    payload?.relayPeerPlan,
    payload?.relayPeerAppend,
    payload?.relayPeerAppendSsh,
    payload?.internalServicePeerRuntimeStatus,
    payload?.internalServicePeerApply,
    payload?.internalServicePeerHostRunnerEnsure,
    payload?.awxCredentialSync,
    payload?.awxObjectSync,
    payload?.awxLaunch
  ].find((item) => item?.status === 'blocked' || item?.status === 'failed');
  if (!blockedResult) return '';
  const reasons = asArray(blockedResult.blockedReasons);
  if (blockedResult.status === 'failed') {
    return reasons.length
      ? `Action failed: ${reasons.join('; ')}`
      : 'Action failed. Review action evidence before continuing.';
  }
  return reasons.length
    ? `Action blocked: ${reasons.join('; ')}`
    : 'Action blocked. Review action evidence before continuing.';
}

function pushSetupRunStep(action, status, message) {
  const existing = asArray(state.setupRun.steps);
  state.setupRun.steps = [
    ...existing,
    {
      id: `${setupActionKey(action)}:${Date.now()}`,
      actionId: action.actionId,
      label: action.label || action.actionId,
      status,
      message
    }
  ].slice(-8);
}

function replaceLatestSetupRunStep(actionId, status, message) {
  const steps = asArray(state.setupRun.steps);
  const index = steps.map((step) => step.actionId).lastIndexOf(actionId);
  if (index < 0) {
    state.setupRun.steps = [
      ...steps,
      {
        id: `${actionId}:${Date.now()}`,
        actionId,
        label: actionId,
        status,
        message
      }
    ].slice(-8);
    return;
  }
  state.setupRun.steps = steps.map((step, stepIndex) => stepIndex === index
    ? { ...step, status, message }
    : step);
}

function setupActionKey(action) {
  return `${action?.actionId || 'action'} ${action?.path || ''}`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setupHeadline(summary, action) {
  if (!action) return `${summary.siteId} is waiting`;
  return `${summary.siteId}: ${action.label}`;
}

function recommendedButtonLabel(action) {
  const needsReview = asArray(action.confirmFields).length > 0 || action.risk === 'high';
  return needsReview ? 'Review & Continue' : 'Run Setup';
}

function actionGuidanceText(action) {
  const map = {
    'site-slot.preflight.create': '先做 preflight：只创建检查执行，不会改远端主机。',
    'site-slot.apply.confirm': '确认 apply manifest：这是进入部署/runner 前的审批点。',
    'site-slot.runner.awx-shadow': '高级备用：创建 AWX shadow runner session。',
    'site-slot.runner.remote-ssh': '创建 Remote SSH runner session，由 Internal 直接把 slot artifact 和配置下发到远端。',
    'site-slot.runner.simulate': '创建模拟 runner session，用于本机 shadow 验证。',
    'site-slot.worker-job.create': '创建 worker job。Oversea 和 Domestic 默认走 Internal Remote SSH handoff。',
    'site-slot.worker-run.awx-sync-plan': '生成 AWX 对象计划，先预览 inventory、credential、job template 名称。',
    'site-slot.worker-run.awx-credential-sync': '把当前 SSH Profile 写成 AWX Machine Credential，需要确认和 API token。',
    'site-slot.worker-run.awx-object-sync': '在 AWX 中创建/更新 organization、project、inventory、host 和 job template。',
    'site-slot.worker-run.awx-launch': '提交 AWX job，真正执行 Ansible 并把结果回写成 worker report。',
    'site-slot.worker-run.remote-ssh-gate': '先检查 Remote SSH 执行边界和 SSH Profile，不会改远端主机。',
    'site-slot.worker-run.remote-ssh-readonly-probe': '通过 SSH 做只读探测，收集 OS、Docker、磁盘和访问栈状态证据。',
    'site-slot.worker-run.remote-ssh-execute': '通过 Remote SSH 执行 Internal-controlled artifact push：Domestic 按订阅出网、Docker、服务、peer center 顺序部署；Oversea 同步 Docker hysteria2。',
    'site-slot.worker-run.artifact-push-remote-ssh-plan': '生成 Remote SSH artifact push 计划报告，便于审计下发内容。',
    'site-slot.domestic-wg.materialize': 'Internal 生成或复用 Domestic WG secret，并重新 materialize ready artifact。换公网 IP 只更新 endpoint；换整机时显式设置 rotateRelayKey=true 和 confirmRotate=true。',
    'site-slot.domestic-relay-peer-append-awx.prepare': '高级备用：为 Domestic relay peer append 准备 AWX worker job。',
    'site-slot.domestic-relay-peer-append-ssh.prepare': '准备 Domestic Remote SSH worker job；需要先绑定 SSH Profile。',
    'site-slot.worker-run.domestic-relay-readonly-probe': '先只读检查 Domestic WG relay 状态。',
    'site-slot.worker-run.domestic-relay-peer-append': '生成 Home peer append handoff，确认 lease/public key 和安全边界。'
  };
  return map[action.actionId] || `${action.gate || 'gate'} / ${action.reason || 'review next action'}`;
}

function setupActionGuidanceText(pipeline, action) {
  if (!action) return '';
  const summary = pipeline?.summary || {};
  if (summary.kind !== 'domestic') return actionGuidanceText(action);
  const plan = pipeline?.plan || {};
  const profile = inspectorSshProfile('domestic', summary.siteId);
  const planProfileId = plan.ssh?.profileId || '';
  const activeProfileId = profile?.profileId || '';
  const profileMatchesPlan = Boolean(planProfileId && (!activeProfileId || planProfileId === activeProfileId));
  if (plan.network?.mode === 'offline-manual') {
    const bootstrap = domesticBootstrapOverseaSite();
    return bootstrap
      ? `当前 plan 是 offline-manual，缺少 Oversea bootstrap。已发现可用 ${bootstrap.siteId}，请重新 Create Plan 生成 oversea-assisted Domestic plan。`
      : '当前 Domestic 无公网出站且没有可用 Oversea bootstrap slot。先安装/同步一个 Oversea，再回来重新 Create Plan。';
  }
  if (!planProfileId) {
    return '当前 Domestic plan 还没有绑定 SSH Profile。先在 SSH Access 保存 profile 后点击 Create Plan，再从 Preflight / Apply 进入 Remote SSH。';
  }
  if (!profileMatchesPlan) {
    return `当前 plan 绑定的是 ${planProfileId}，表单选中的是 ${activeProfileId || '未选择'}。如要使用新 SSH，请先点击 Create Plan 生成新的 Domestic plan。`;
  }
  if (action.actionId === 'site-slot.runner.remote-ssh') {
    return `当前 plan 已绑定 ${planProfileId}，不需要再次 Create Plan。Review & Continue 会创建 Remote SSH runner，之后继续 Create Worker Job、SSH Gate、Readonly Probe 和 Domestic install/sync。`;
  }
  if (action.actionId === 'site-slot.domestic-relay-peer-append-ssh.prepare') {
    return `当前 plan 已绑定 ${planProfileId}。Review & Continue 会创建 Domestic Remote SSH worker job，之后执行 SSH Gate、Readonly Probe，再进行 WG relay / H2I / DNS 远端同步。`;
  }
  if (action.actionId === 'site-slot.worker-job.create') {
    return '下一步会把 Remote SSH runner 变成 Domestic worker job；随后进入 SSH Gate、Readonly Probe 和远端同步。';
  }
  if (action.actionId === 'site-slot.domestic-wg.materialize') {
    return '下一步在 Internal 生成/复用 WG relay secret，并把 wireguard-config materialize 成 ready artifact；不会修改 Domestic 主机。';
  }
  if (action.actionId === 'site-slot.worker-run.remote-ssh-gate') {
    return '下一步只检查 SSH Profile、远端执行边界和 artifact gate，不会修改 Domestic 主机。通过后再做 Readonly Probe。';
  }
  if (action.actionId === 'site-slot.worker-run.remote-ssh-readonly-probe') {
    return '下一步只读探测 Domestic 主机的 OS、Docker、WG 和服务状态；通过后再执行远端安装/同步。';
  }
  if (action.actionId === 'site-slot.worker-run.remote-ssh-execute') {
    return '下一步会通过 Internal Remote SSH 下发 Domestic artifact，按 Oversea 订阅出网、Docker runtime、Docker services、WG/H2I peer center 的顺序执行远端部署。';
  }
  return actionGuidanceText(action);
}

function setupNeedsDomesticPlan(pipeline) {
  const summary = pipeline?.summary || {};
  if (summary.kind !== 'domestic') return false;
  const plan = pipeline?.plan || {};
  const profile = inspectorSshProfile('domestic', summary.siteId);
  const activeProfileId = profile?.profileId || selectedSshProfileId();
  const planProfileId = plan.ssh?.profileId || '';
  if (!activeProfileId) return false;
  return !planProfileId || planProfileId !== activeProfileId || (plan.network?.mode === 'offline-manual' && Boolean(domesticBootstrapOverseaSite()));
}

function renderSetupActionChain(pipeline, action) {
  const summary = pipeline?.summary || {};
  if (summary.kind !== 'domestic' || !action) return '';
  const plan = pipeline?.plan || {};
  const profile = inspectorSshProfile('domestic', summary.siteId);
  const planProfileId = plan.ssh?.profileId || '';
  const activeProfileId = profile?.profileId || '';
  const needsPlan = !planProfileId
    || (activeProfileId && planProfileId !== activeProfileId)
    || (plan.network?.mode === 'offline-manual' && Boolean(domesticBootstrapOverseaSite()));
  const steps = needsPlan
    ? ['Save SSH', 'Create Plan', 'Preflight', 'Apply', 'WG Secret', 'Remote SSH', 'Install / Sync']
    : ['Plan bound', 'WG Secret', 'Preflight', 'Apply', 'Remote SSH Runner', 'Worker Job', 'SSH Gate', 'Readonly Probe', 'Install / Sync'];
  const current = needsPlan
    ? 'Create Plan'
    : setupChainCurrentStep(action.actionId);
  return `
    <ol class="setup-next-chain" aria-label="Domestic setup chain">
      ${steps.map((step) => `
        <li data-current="${step === current ? 'true' : 'false'}">${escapeHtml(step)}</li>
      `).join('')}
    </ol>
  `;
}

function setupChainCurrentStep(actionId) {
  if (actionId === 'site-slot.domestic-wg.materialize') return 'WG Secret';
  if (actionId === 'site-slot.preflight.create') return 'Preflight';
  if (actionId === 'site-slot.apply.confirm') return 'Apply';
  if (actionId === 'site-slot.runner.remote-ssh') return 'Remote SSH Runner';
  if (actionId === 'site-slot.worker-job.create' || actionId === 'site-slot.domestic-relay-peer-append-ssh.prepare') return 'Worker Job';
  if (actionId === 'site-slot.worker-run.remote-ssh-gate') return 'SSH Gate';
  if (actionId === 'site-slot.worker-run.remote-ssh-readonly-probe') return 'Readonly Probe';
  if (actionId === 'site-slot.worker-run.remote-ssh-execute' || actionId === 'site-slot.worker-run.domestic-relay-peer-append-ssh') return 'Install / Sync';
  return '';
}

function preferredNextAction(actions) {
  const preferred = actionFromFocus(actions, state.preferredActionFocus);
  return preferred || defaultPreferredAction(actions) || actions.find((action) => action.allowed) || actions[0];
}

function defaultPreferredAction(actions) {
  const candidates = asArray(actions).filter((action) => action.allowed);
  const priority = [
    'site-slot.domestic-wg.materialize',
    'site-slot.preflight.create',
    'site-slot.apply.confirm',
    'site-slot.runner.remote-ssh',
    'site-slot.runner.simulate',
    'site-slot.worker-job.create',
    'site-slot.worker-run.remote-ssh-gate',
    'site-slot.worker-run.remote-ssh-readonly-probe',
    'site-slot.worker-run.remote-ssh-execute',
    'site-slot.worker-run.artifact-push-remote-ssh-plan',
    'site-slot.domestic-relay-peer-append-ssh.prepare',
    'site-slot.worker-run.domestic-relay-readonly-probe'
  ];
  for (const actionId of priority) {
    const action = candidates.find((item) => item.actionId === actionId);
    if (action) return action;
  }
  return null;
}

function actionFromFocus(actions, focus) {
  if (!focus) return null;
  const candidates = asArray(actions).filter((action) => action.allowed);
  if (focus.jobId) {
    const pathNeedle = `/worker-jobs/${focus.jobId}/`;
    const byJob = candidates.filter((action) => String(action.path || '').includes(pathNeedle));
    for (const actionId of asArray(focus.actionIds)) {
      const action = byJob.find((item) => item.actionId === actionId);
      if (action) return action;
    }
    return byJob[0] || null;
  }
  if (focus.actionId) return candidates.find((action) => action.actionId === focus.actionId) || null;
  return null;
}

function renderNextGate(action) {
  if (!action) return '';
  return `
    <section class="next-gate" data-allowed="${action.allowed ? 'true' : 'false'}">
      <div>
        <span>Next Gate</span>
        <strong>${escapeHtml(action.label)}</strong>
        <small>${escapeHtml(action.gate)} / ${escapeHtml(action.reason)}</small>
      </div>
      <button class="secondary-button" type="button" data-action-next ${action.allowed ? '' : 'disabled'}>Continue</button>
    </section>
  `;
}

function selectPipelineAction(action) {
  const body = materializeActionBodyTemplate(action);
  state.selectedAction = action;
  state.selectedActionBody = formatJson(body);
  prepareAwxActionDraft(action, body);
}

function renderActionConfirm(action) {
  const body = state.selectedAction && sameAction(state.selectedAction, action) && state.selectedActionBody
    ? state.selectedActionBody
    : formatJson(materializeActionBodyTemplate(action));
  const bodyObject = parseActionBodyObject(body);
  if (bodyObject) {
    syncDomesticPeerDraftFromObject(bodyObject);
    prepareAwxActionDraft(action, bodyObject);
  }
  return `
    <section class="action-confirm" aria-label="Action confirmation">
      <div class="action-confirm-head">
        <div>
          <h4>${escapeHtml(action.label)}</h4>
          <span>${escapeHtml(action.gate)} / ${escapeHtml(action.risk)}</span>
        </div>
        <span class="risk-chip" data-risk="${escapeHtml(action.risk)}">${escapeHtml(action.risk)}</span>
      </div>
      ${action.confirmFields && action.confirmFields.length ? `
        <div class="confirm-fields">
          ${action.confirmFields.map((field) => {
            const checked = bodyObject && bodyObject[field] === true;
            return `
            <label>
              <input type="checkbox" data-confirm-field="${escapeHtml(field)}" ${checked ? 'checked' : ''} />
              <span>${escapeHtml(field)}</span>
            </label>
          `;
          }).join('')}
        </div>
      ` : ''}
      ${renderHomePeerQuickFields(body)}
      ${renderAwxActionQuickFields(body, action)}
      <label class="action-body-editor">
        <span>Action Body</span>
        <textarea class="action-body" data-action-body spellcheck="false">${escapeHtml(body)}</textarea>
        <small>Replace angle-bracket placeholders before executing.</small>
      </label>
      <div class="action-controls">
        <button class="secondary-button" type="button" data-action-cancel>Cancel</button>
        <button class="primary-button" type="button" data-action-execute>${state.actionBusy ? 'Running' : 'Execute'}</button>
      </div>
    </section>
  `;
}

async function executeSelectedAction(options = {}) {
  const action = state.selectedAction;
  if (state.actionBusy) return { ok: false, error: new Error('Another action is already running. Wait for the current gate to finish.') };
  if (!action) return { ok: false, error: new Error('Select an allowed action before executing.') };
  if (!action.allowed) return { ok: false, error: new Error(action.reason || `${action.label} is locked by policy.`) };
  const resumeSetupAfterSuccess = state.setupRun.status === 'waiting-confirm';
  state.actionBusy = true;
  renderPipelineActions(state.currentActions);
  renderInspector();
  try {
    const payload = await fetchJson('/internal/v1/admin/actions/execute', {
      method: 'POST',
      body: {
        actionId: action.actionId,
        path: action.path,
        body: actionBodyForExecution(action)
      }
    });
    syncDomesticPeerDraftFromPayload(payload);
    state.preferredActionFocus = nextActionFocusFromResult(action, payload);
    state.actionFeedback = {
      planId: state.selectedPlanId,
      kind: 'success',
      message: summarizeActionPayload(action, payload),
      detail: summarizeActionDetail(payload),
      awxSummary: awxSummaryFromPayload(payload)
    };
    state.pendingEvidenceFocus = options.openEvidence === false ? null : evidenceFocusFromActionPayload(payload, state.selectedPlanId);
    if (state.pendingEvidenceFocus?.planId) state.selectedPlanId = state.pendingEvidenceFocus.planId;
    state.selectedAction = null;
    state.selectedActionBody = null;
    await refreshAdmin();
    if (resumeSetupAfterSuccess && options.resumeSetup !== false) {
      state.setupRun = {
        active: true,
        status: 'running',
        message: 'Approval recorded. Continuing setup...',
        steps: asArray(state.setupRun.steps)
      };
      window.setTimeout(() => {
        void continueSetupRun();
      }, 0);
      return { ok: true, payload };
    }
    const monitorReason = options.monitor === false ? '' : postActionMonitorReason(action, payload);
    if (monitorReason) {
      void monitorPipelineProgress({
        planId: state.selectedPlanId,
        reason: monitorReason
      });
    }
    return { ok: true, payload };
  } catch (error) {
    state.pendingEvidenceFocus = null;
    state.actionFeedback = {
      planId: state.selectedPlanId,
      kind: 'error',
      message: error.message,
      detail: null
    };
    renderPipelineActions(state.currentActions);
    renderInspector();
    return { ok: false, error };
  } finally {
    state.actionBusy = false;
    renderSetupGuidance(state.currentPipeline, state.currentActions);
    renderPipelineActions(state.currentActions);
    renderInspector();
  }
}

function materializeActionBodyTemplate(action, overrides = {}) {
  const now = new Date();
  const changeWindowStart = now.toISOString();
  const changeWindowEnd = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  const requestId = `desktop-${String(action?.actionId || 'admin-action').replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
  const homePeer = runtimeDomesticPeerDraft();
  const body = replaceActionTemplateValue(action?.bodyTemplate || {}, {
    '<change-window-start-iso>': changeWindowStart,
    '<change-window-end-iso>': changeWindowEnd,
    '<internal-base-url>': workerInternalBaseUrl(),
    '<worker-internal-base-url>': workerInternalBaseUrl(),
    '<oversea-callback-base-url>': overseaCallbackBaseUrlFromForm() || '',
    '<product-id>': homePeer.productId || MX_H2I_PRODUCT_ID,
    '<launcher-network-lease-id>': homePeer.leaseId || '<launcher-network-lease-id>',
    '<home-lease-ip>': homePeer.leaseIp || '<home-lease-ip>',
    '<home-wg-public-key>': homePeer.publicKey || '<home-wg-public-key>',
    '<request-id>': requestId
  });
  return awxActionBodyDefaults(action, normalizeActionBodyTemplate(action, { ...body, ...overrides }));
}

function normalizeActionBodyTemplate(action, body) {
  if (action?.actionId !== 'site-slot.domestic-wg.materialize' || !body || typeof body !== 'object' || Array.isArray(body)) {
    return body;
  }
  const normalized = { ...body };
  if (normalized.internalDirectEnabled !== true && isAngleBracketPlaceholder(normalized.internalDirectEndpoint)) {
    delete normalized.internalDirectEndpoint;
  }
  return normalized;
}

function replaceActionTemplateValue(value, replacements) {
  if (Array.isArray(value)) return value.map((item) => replaceActionTemplateValue(item, replacements));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceActionTemplateValue(item, replacements)]));
  }
  if (typeof value !== 'string') return value;
  return Object.prototype.hasOwnProperty.call(replacements, value) ? replacements[value] : value;
}

function isAngleBracketPlaceholder(value) {
  return typeof value === 'string' && /<[^>]+>/.test(value);
}

function actionBodyForExecution(action) {
  const text = state.selectedAction && sameAction(state.selectedAction, action) && state.selectedActionBody
    ? state.selectedActionBody
    : formatJson(materializeActionBodyTemplate(action));
  if (!isActionBodyExecutable(text)) {
    if (!text.trim()) throw new Error('Action body is empty.');
    if (hasUnresolvedActionPlaceholder(text)) {
      throw new Error('Action body still contains angle-bracket placeholders. Fill the quick fields before executing.');
    }
    throw new Error('Action body JSON is invalid.');
  }
  const body = JSON.parse(text);
  if (action?.actionId === 'site-slot.worker-run.remote-ssh-execute') {
    body.executeWorkerHandoff = true;
  }
  syncDomesticPeerDraftFromObject(body);
  return awxActionBodyForExecution(action, body);
}

function isActionBodyExecutable(text) {
  if (!text.trim()) return false;
  if (hasUnresolvedActionPlaceholder(text)) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function hasUnresolvedActionPlaceholder(text) {
  return /<[^>\n]+>/.test(text);
}

function launcherLeaseById(leaseId) {
  return asArray(state.launcherLeases).find((lease) => lease?.leaseId === leaseId) || null;
}

function launcherLeaseRole(lease) {
  if (lease?.identityKind === 'user') return 'user';
  if (lease?.identityKind === 'anonymous') return 'guest';
  return inferDomesticPeerRole(lease?.leaseIp) || 'guest';
}

function launcherLeaseLabel(lease) {
  const identity = lease.identityKind === 'user' ? 'user' : 'anonymous';
  const product = launcherProductDisplayName(lease.productId || MX_H2I_PRODUCT_ID, launcherProductById(lease.productId));
  const device = lease.deviceLabel || lease.deviceId || lease.installId || lease.leaseId;
  const mode = lease.launcherMode ? ` / ${lease.launcherMode}` : '';
  return `${product} ${identity} / ${lease.leaseIp}${mode} / ${device}`;
}

function launcherLeaseIsStandalone(lease) {
  if (!lease) return false;
  if (lease.launcherMode === 'standalone') return true;
  if (lease.launcherMode === 'embed') return false;
  const product = launcherProductById(lease.productId);
  return lease.productId === MX_H2I_PRODUCT_ID || product?.mode === 'standalone';
}

function leaseLooksGeneratedBySmoke(lease) {
  const values = [
    lease?.installId,
    lease?.deviceId,
    lease?.deviceLabel,
    lease?.createdBy,
    lease?.updatedBy,
    lease?.leaseKey
  ].map((value) => String(value || '').toLowerCase());
  return values.some((value) => value.startsWith('desktop-admin')
    || value.includes('desktop-admin')
    || value.includes('http-smoke')
    || value.includes('smoke'));
}

function launcherLeaseIsRuntimeClient(lease) {
  return launcherLeaseIsStandalone(lease)
    && lease?.leaseId
    && lease?.leaseIp
    && lease?.publicKey
    && lease?.status === 'active'
    && !leaseLooksGeneratedBySmoke(lease);
}

function launcherLeaseIsActiveClientRecord(lease, now = new Date()) {
  if (!launcherLeaseIsStandalone(lease)
    || !lease?.leaseId
    || !lease?.leaseIp
    || lease?.status !== 'active'
    || leaseLooksGeneratedBySmoke(lease)) return false;
  const nowMs = now.getTime();
  const expiresAt = Date.parse(lease.expiresAt || '');
  if (Number.isFinite(expiresAt)) return expiresAt > nowMs;
  const updatedAt = Date.parse(lease.updatedAt || lease.createdAt || '');
  return Number.isFinite(updatedAt) ? updatedAt + LAUNCHER_NETWORK_LEASE_TTL_MS > nowMs : true;
}

function selectableLauncherLeases() {
  return asArray(state.launcherLeases)
    .filter((lease) => launcherLeaseIsRuntimeClient(lease))
    .sort((left, right) => launcherLeaseLabel(left).localeCompare(launcherLeaseLabel(right)));
}

function knownGeneratedLeaseByIp(leaseIp) {
  if (!leaseIp) return null;
  return asArray(state.launcherLeases).find((lease) => lease?.leaseIp === leaseIp && leaseLooksGeneratedBySmoke(lease)) || null;
}

function cleanHomePeerTextValue(value) {
  const text = String(value || '').trim();
  return text && !hasUnresolvedActionPlaceholder(text) ? text : '';
}

function cleanHomePeerLeaseIp(value) {
  const leaseIp = cleanHomePeerTextValue(value);
  if (!leaseIp || knownGeneratedLeaseByIp(leaseIp)) return '';
  return leaseIp;
}

function peerRoleLabel(role, secondOctet) {
  const octet = normalizeProductSecondOctet(secondOctet);
  return role === 'user'
    ? `account login / 10.${octet}.0.1+`
    : `anonymous / 10.${octet}.100.1+`;
}

function runtimeDomesticPeerDraft() {
  const lease = launcherLeaseById(state.domesticPeerDraft.leaseId);
  if (launcherLeaseIsRuntimeClient(lease)) {
    const productId = normalizeStandaloneProductId(lease.productId || state.domesticPeerDraft.productId || MX_H2I_PRODUCT_ID);
    const product = launcherProductNetwork(productId);
    const productSecondOctet = productSecondOctetFromIp(lease.leaseIp)
      || productSecondOctetFromProduct(product)
      || state.domesticPeerDraft.productSecondOctet
      || defaultProductSecondOctet(productId, product?.mode);
    return {
      lease,
      leaseId: lease.leaseId || '',
      leaseIp: lease.leaseIp || '',
      publicKey: lease.publicKey || '',
      peerRole: launcherLeaseRole(lease),
      productId,
      productSecondOctet
    };
  }
  const leaseIp = cleanHomePeerLeaseIp(state.domesticPeerDraft.leaseIp);
  const productId = normalizeStandaloneProductId(state.domesticPeerDraft.productId || MX_H2I_PRODUCT_ID);
  const product = launcherProductNetwork(productId);
  const peerRole = inferDomesticPeerRole(leaseIp) || state.domesticPeerDraft.peerRole || 'guest';
  const productSecondOctet = productSecondOctetFromIp(leaseIp)
    || state.domesticPeerDraft.productSecondOctet
    || productSecondOctetFromProduct(product)
    || defaultProductSecondOctet(productId, product?.mode);
  return {
    lease: null,
    leaseId: '',
    leaseIp,
    publicKey: leaseIp ? cleanHomePeerTextValue(state.domesticPeerDraft.publicKey) : '',
    peerRole,
    productId,
    productSecondOctet
  };
}

function renderHomePeerQuickFields(bodyText) {
  const body = parseActionBodyObject(bodyText);
  const hasHomePeer = body && ('leaseId' in body || 'leaseIp' in body || 'publicKey' in body || 'peerRole' in body);
  if (!hasHomePeer) return '';
  const bodyLeaseId = typeof body.leaseId === 'string' && !hasUnresolvedActionPlaceholder(body.leaseId)
    ? body.leaseId
    : '';
  const selectedBodyLease = bodyLeaseId ? launcherLeaseById(bodyLeaseId) : null;
  if (launcherLeaseIsRuntimeClient(selectedBodyLease)) applyLauncherLeaseToDomesticPeerDraft(selectedBodyLease);
  const draft = runtimeDomesticPeerDraft();
  const product = launcherProductNetwork(draft.productId);
  const leaseIp = draft.leaseIp;
  const publicKey = draft.publicKey;
  const productSecondOctet = draft.productSecondOctet;
  const leaseIpPlaceholder = draft.peerRole === 'user'
    ? `10.${productSecondOctet}.0.x`
    : `10.${productSecondOctet}.100.x`;
  const leases = selectableLauncherLeases();
  const leaseOptions = leases.map((lease) => `
    <option value="${escapeHtml(lease.leaseId)}" ${lease.leaseId === draft.leaseId ? 'selected' : ''}>
      ${escapeHtml(launcherLeaseLabel(lease))}
    </option>
  `).join('');
  const leaseControl = leases.length > 0
    ? `<select data-home-peer-field="leaseId">
        <option value="" ${draft.leaseId ? '' : 'selected'}>Select standalone client lease</option>
        ${leaseOptions}
      </select>`
    : `<input value="${escapeHtml(state.launcherLeasesError || 'No MX-H2I/Luopan client lease yet')}" readonly />`;
  return `
    <section class="home-peer-fields" aria-label="Home relay peer">
      <label class="home-peer-lease-field">
        <span>Launcher Standalone Peer Lease</span>
        ${leaseControl}
      </label>
      <label class="home-peer-readonly">
        <span>Identity</span>
        <input data-home-peer-field="identityLabel" value="${escapeHtml(peerRoleLabel(draft.peerRole, productSecondOctet))}" readonly />
      </label>
      <label class="home-peer-readonly">
        <span>Lease IP</span>
        <input value="${escapeHtml(leaseIp)}" placeholder="${escapeHtml(leaseIpPlaceholder)}" readonly />
      </label>
      <label class="home-peer-public-key-field home-peer-readonly">
        <span>WG Public Key</span>
        <input value="${escapeHtml(publicKey)}" placeholder="created by MX-H2I/Luopan client" readonly />
      </label>
      <div class="home-peer-route-field">
        <strong>${escapeHtml(launcherProductDisplayName(draft.productId, product))}: Domestic ${escapeHtml(draft.lease?.domesticGatewayIp || '10.88.0.1')}</strong>
        <small>to Internal ${escapeHtml(product?.internalControlIp || '10.88.88.88')}</small>
      </div>
    </section>
  `;
}

function renderAwxActionQuickFields(bodyText, action) {
  if (!isAwxApiAction(action)) return '';
  const body = parseActionBodyObject(bodyText) || {};
  prepareAwxActionDraft(action, body);
  const providerId = state.awxActionDraft.providerId || awxActionDefaultProviderId(action);
  const timeoutSeconds = state.awxActionDraft.timeoutSeconds || String(awxActionDefaultTimeout(action, body));
  const providers = asArray(state.awxProviders);
  const providerOptions = providers.map((provider) => `
    <option value="${escapeHtml(provider.providerId)}" ${provider.providerId === providerId ? 'selected' : ''}>
      ${escapeHtml(provider.name || provider.providerId)} / ${escapeHtml(provider.defaultKind || 'all')}
    </option>
  `).join('');
  const missingSelectedProvider = providerId && !providers.some((provider) => provider.providerId === providerId)
    ? `<option value="${escapeHtml(providerId)}" selected>${escapeHtml(providerId)}</option>`
    : '';
  const emptyProviderOption = !providerId && providers.length === 0
    ? '<option value="">Save provider first</option>'
    : '';
  return `
    <section class="awx-action-fields" aria-label="AWX execution">
      <label>
        <span>AWX Provider</span>
        <select data-awx-action-field="providerId">
          ${emptyProviderOption}
          ${missingSelectedProvider}
          ${providerOptions}
        </select>
      </label>
      ${awxActionNeedsToken(action) ? `
        <label>
          <span>AWX Token</span>
          <input data-awx-action-field="token" value="${escapeHtml(state.awxActionDraft.token)}" placeholder="bearer token" type="password" />
        </label>
      ` : ''}
      <label>
        <span>Timeout</span>
        <input data-awx-action-field="timeoutSeconds" inputmode="numeric" min="1" type="number" value="${escapeHtml(timeoutSeconds)}" />
      </label>
      ${action.actionId === 'site-slot.worker-run.awx-launch' ? `
        <label class="awx-action-toggle">
          <span>Wait</span>
          <input data-awx-action-field="waitForCompletion" type="checkbox" ${state.awxActionDraft.waitForCompletion !== false ? 'checked' : ''} />
        </label>
      ` : ''}
    </section>
  `;
}

function syncHomePeerField(input) {
  const field = input.dataset.homePeerField;
  if (field === 'leaseId') {
    state.domesticPeerDraft.leaseId = input.value.trim();
    const lease = launcherLeaseById(state.domesticPeerDraft.leaseId);
    if (launcherLeaseIsRuntimeClient(lease)) {
      applyLauncherLeaseToDomesticPeerDraft(lease);
    } else {
      state.domesticPeerDraft.leaseId = '';
      state.domesticPeerDraft.leaseIp = '';
      state.domesticPeerDraft.publicKey = '';
      state.domesticPeerDraft.peerRole = 'guest';
    }
  }
}

function applyLauncherLeaseToDomesticPeerDraft(lease) {
  state.domesticPeerDraft.productId = normalizeStandaloneProductId(lease.productId || state.domesticPeerDraft.productId || MX_H2I_PRODUCT_ID);
  state.domesticPeerDraft.productSecondOctet = productSecondOctetFromIp(lease.leaseIp)
    || productSecondOctetFromProduct(launcherProductById(lease.productId))
    || state.domesticPeerDraft.productSecondOctet
    || '89';
  state.domesticPeerDraft.leaseId = lease.leaseId || state.domesticPeerDraft.leaseId;
  state.domesticPeerDraft.leaseIp = lease.leaseIp || state.domesticPeerDraft.leaseIp;
  state.domesticPeerDraft.publicKey = lease.publicKey || state.domesticPeerDraft.publicKey;
  state.domesticPeerDraft.peerRole = launcherLeaseRole(lease);
}

function inferDomesticPeerRole(leaseIp) {
  const parts = String(leaseIp || '').split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return null;
  if (parts[0] !== 10 || parts[1] < 1 || parts[1] > 254 || parts[1] === 88) return null;
  if (parts[2] < 0 || parts[2] > 254 || parts[3] < 1 || parts[3] > 254) return null;
  return parts[2] >= 100 ? 'guest' : 'user';
}

function syncAwxActionField(input) {
  const field = input.dataset.awxActionField;
  if (field === 'providerId') {
    state.awxActionDraft.providerId = input.value.trim();
  } else if (field === 'token') {
    state.awxActionDraft.token = input.value.trim();
  } else if (field === 'timeoutSeconds') {
    state.awxActionDraft.timeoutSeconds = input.value.trim();
  } else if (field === 'waitForCompletion') {
    state.awxActionDraft.waitForCompletion = input.checked;
  }
}

function updateSelectedActionBodyFromHomePeer() {
  const bodyInput = pipelineActions.querySelector('[data-action-body]');
  if (!bodyInput) return;
  const body = parseActionBodyObject(bodyInput.value);
  if (!body) return;
  const homePeer = runtimeDomesticPeerDraft();
  if ('productId' in body) body.productId = homePeer.productId || MX_H2I_PRODUCT_ID;
  if ('leaseId' in body) body.leaseId = homePeer.leaseId || '<launcher-network-lease-id>';
  if ('peerRole' in body) body.peerRole = homePeer.peerRole;
  if ('leaseIp' in body) body.leaseIp = homePeer.leaseIp || '<home-lease-ip>';
  if ('publicKey' in body) body.publicKey = homePeer.publicKey || '<home-wg-public-key>';
  state.selectedActionBody = formatJson(body);
  bodyInput.value = state.selectedActionBody;
  const identityInput = pipelineActions.querySelector('[data-home-peer-field="identityLabel"]');
  if (identityInput) identityInput.value = peerRoleLabel(homePeer.peerRole, homePeer.productSecondOctet);
  const leaseSelect = pipelineActions.querySelector('[data-home-peer-field="leaseId"]');
  if (leaseSelect) leaseSelect.value = homePeer.leaseId;
}

function updateSelectedActionBodyFromAwxDraft() {
  const bodyInput = pipelineActions.querySelector('[data-action-body]');
  if (!bodyInput || !isAwxApiAction(state.selectedAction)) return;
  const body = parseActionBodyObject(bodyInput.value);
  if (!body) return;
  const providerId = blankToNull(state.awxActionDraft.providerId);
  const timeoutSeconds = positiveNumberOrNull(state.awxActionDraft.timeoutSeconds);
  if (providerId) body.awxProviderId = providerId;
  if (timeoutSeconds) body.timeoutSeconds = timeoutSeconds;
  if (state.selectedAction.actionId === 'site-slot.worker-run.awx-launch') {
    body.waitForCompletion = state.awxActionDraft.waitForCompletion !== false;
  }
  state.selectedActionBody = formatJson(body);
  bodyInput.value = state.selectedActionBody;
}

function syncDomesticPeerDraftFromBodyText(text) {
  const body = parseActionBodyObject(text);
  if (body) syncDomesticPeerDraftFromObject(body);
}

function syncAwxActionDraftFromBodyText(text) {
  const body = parseActionBodyObject(text);
  if (body) prepareAwxActionDraft(state.selectedAction, body);
}

function syncDomesticPeerDraftFromPayload(payload) {
  syncDomesticPeerDraftFromObject(payload?.relayPeerPlan?.homePeer);
  syncDomesticPeerDraftFromObject(payload?.relayPeerAppend?.homePeer);
  syncDomesticPeerDraftFromObject(payload?.relayPeerAppendSsh?.homePeer);
  syncDomesticPeerDraftFromObject(payload?.report?.stepReports?.map((step) => parseActionBodyObject(step.stdout)).find((item) => item?.homePeer)?.homePeer);
}

function syncDomesticPeerDraftFromObject(value) {
  if (!value || typeof value !== 'object') return;
  const role = value.peerRole || value.role;
  const productId = typeof value.productId === 'string' && !hasUnresolvedActionPlaceholder(value.productId) ? normalizeStandaloneProductId(value.productId) : null;
  const leaseId = typeof value.leaseId === 'string' && !hasUnresolvedActionPlaceholder(value.leaseId) ? value.leaseId : null;
  const leaseIp = typeof value.leaseIp === 'string' && !hasUnresolvedActionPlaceholder(value.leaseIp) ? value.leaseIp : null;
  const publicKey = typeof value.publicKey === 'string' && !hasUnresolvedActionPlaceholder(value.publicKey) ? value.publicKey : null;
  if (productId) {
    state.domesticPeerDraft.productId = productId;
    state.domesticPeerDraft.productSecondOctet = productSecondOctetFromProduct(launcherProductById(productId))
      || state.domesticPeerDraft.productSecondOctet
      || defaultProductSecondOctet(productId);
  }
  if (leaseId) {
    const lease = launcherLeaseById(leaseId);
    if (launcherLeaseIsRuntimeClient(lease)) {
      state.domesticPeerDraft.leaseId = leaseId;
      applyLauncherLeaseToDomesticPeerDraft(lease);
    }
  }
  if (role === 'user' || role === 'guest') state.domesticPeerDraft.peerRole = role;
  if (leaseIp && !knownGeneratedLeaseByIp(leaseIp)) {
    state.domesticPeerDraft.leaseIp = leaseIp;
    const inferredRole = inferDomesticPeerRole(leaseIp);
    if (inferredRole) state.domesticPeerDraft.peerRole = inferredRole;
    const inferredSecondOctet = productSecondOctetFromIp(leaseIp);
    if (inferredSecondOctet) state.domesticPeerDraft.productSecondOctet = inferredSecondOctet;
  }
  if (publicKey && (!leaseIp || !knownGeneratedLeaseByIp(leaseIp))) state.domesticPeerDraft.publicKey = publicKey;
}

function parseActionBodyObject(text) {
  try {
    const value = typeof text === 'string' ? JSON.parse(text) : text;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function nextActionFocusFromResult(action, payload) {
  if (action?.actionId === 'site-slot.worker-run.remote-ssh-execute'
    && (payload?.report?.reportId || payload?.workerExecution?.status)) {
    return null;
  }
  const preparedAwxJobId = payload?.relayPeerAppendAwxPrepare?.jobId;
  if (preparedAwxJobId) {
    return {
      jobId: preparedAwxJobId,
      actionIds: [
        'site-slot.worker-run.domestic-relay-readonly-probe',
        'site-slot.worker-run.awx-sync-plan',
        'site-slot.worker-run.awx-credential-sync',
        'site-slot.worker-run.awx-object-sync',
        'site-slot.worker-run.awx-launch',
        'site-slot.worker-run.awx-shadow'
      ]
    };
  }
  const preparedJobId = payload?.relayPeerAppendSshPrepare?.jobId;
  if (preparedJobId) {
    return {
      jobId: preparedJobId,
      actionIds: [
        'site-slot.worker-run.remote-ssh-gate',
        'site-slot.worker-run.domestic-relay-readonly-probe'
      ]
    };
  }
  const jobId = jobIdFromActionPath(action?.path);
  if (!jobId) return state.preferredActionFocus;
  if (action?.actionId === 'site-slot.worker-run.remote-ssh-gate' && payload?.gate?.verdict !== 'passed') {
    return { jobId, actionIds: ['site-slot.worker-run.remote-ssh-gate'] };
  }
  if (action?.actionId === 'site-slot.worker-run.remote-ssh-gate' && payload?.gate?.verdict === 'passed') {
    const job = currentPipelineWorkerJob(jobId);
    return {
      jobId,
      actionIds: isDomesticRelayPeerWorkerJob(job)
        ? ['site-slot.worker-run.domestic-relay-readonly-probe']
        : ['site-slot.worker-run.remote-ssh-readonly-probe', 'site-slot.worker-run.remote-ssh-execute', 'site-slot.worker-run.artifact-push-remote-ssh-plan']
    };
  }
  if (action?.actionId === 'site-slot.worker-run.domestic-relay-readonly-probe'
    && payload?.relayReadOnlyProbe?.status !== 'ready') {
    return { jobId, actionIds: ['site-slot.worker-run.domestic-relay-readonly-probe'] };
  }
  if (action?.actionId === 'site-slot.worker-run.awx-sync-plan'
    && payload?.awxSyncPlan?.status !== 'ready') {
    return { jobId, actionIds: ['site-slot.worker-run.awx-sync-plan', 'site-slot.worker-run.awx-shadow'] };
  }
  if (action?.actionId === 'site-slot.worker-run.awx-credential-sync'
    && payload?.awxCredentialSync?.status !== 'passed') {
    return { jobId, actionIds: ['site-slot.worker-run.awx-credential-sync', 'site-slot.worker-run.awx-sync-plan'] };
  }
  if (action?.actionId === 'site-slot.worker-run.awx-object-sync'
    && payload?.awxObjectSync?.status !== 'passed') {
    return { jobId, actionIds: ['site-slot.worker-run.awx-object-sync', 'site-slot.worker-run.awx-credential-sync', 'site-slot.worker-run.awx-sync-plan'] };
  }
  if (action?.actionId === 'site-slot.worker-run.awx-launch'
    && payload?.awxLaunch?.status === 'blocked') {
    return { jobId, actionIds: ['site-slot.worker-run.awx-launch'] };
  }
  const nextByActionId = {
    'site-slot.worker-run.remote-ssh-gate': ['site-slot.worker-run.domestic-relay-readonly-probe', 'site-slot.worker-run.remote-ssh-readonly-probe', 'site-slot.worker-run.remote-ssh-execute'],
    'site-slot.worker-run.remote-ssh-readonly-probe': ['site-slot.worker-run.remote-ssh-execute', 'site-slot.worker-run.artifact-push-remote-ssh-plan'],
    'site-slot.worker-run.domestic-relay-readonly-probe': ['site-slot.worker-run.remote-ssh-gate'],
    'site-slot.worker-run.awx-sync-plan': ['site-slot.worker-run.awx-credential-sync', 'site-slot.worker-run.awx-object-sync', 'site-slot.worker-run.awx-launch', 'site-slot.worker-run.awx-shadow'],
    'site-slot.worker-run.awx-credential-sync': ['site-slot.worker-run.awx-object-sync', 'site-slot.worker-run.awx-launch'],
    'site-slot.worker-run.awx-object-sync': ['site-slot.worker-run.awx-launch', 'site-slot.worker-run.awx-sync-plan']
  };
  const actionIds = nextByActionId[action?.actionId];
  return actionIds ? { jobId, actionIds } : state.preferredActionFocus;
}

function currentPipelineWorkerJob(jobId) {
  return asArray(state.currentPipeline?.workerJobs).find((job) => job.jobId === jobId) || null;
}

function isDomesticRelayPeerWorkerJob(job) {
  return job?.kind === 'domestic' && (
    job.rollbackPolicy?.strategy === 'restore-domestic-wg-peer-before-append'
    || String(job.worker?.workerId || '').includes('domestic-relay')
  );
}

function jobIdFromActionPath(path) {
  const match = String(path || '').match(/\/worker-jobs\/([^/]+)\//);
  return match ? decodeURIComponent(match[1]) : null;
}

function evidenceFocusFromActionPayload(payload, planId) {
  if (payload?.relayPeerAppendAwxPrepare) return null;
  if (payload?.relayPeerAppendSshPrepare) return null;
  const target = actionPayloadTarget(payload);
  if (target) return { planId: target.object.planId || planId || target.id, kind: target.kind, id: target.id };
  return null;
}

function summarizeActionPayload(action, payload) {
  const target = actionPayloadTarget(payload);
  const created = target?.object
    || payload.relayPeerAppendSsh
    || payload.relayPeerAppend
    || payload.relayReadOnlyProbe
    || payload.awxSyncPlan
    || payload.awxCredentialSync
    || payload.awxObjectSync
    || payload.awxLaunch
    || payload.domesticWgMaterialize
    || payload.internalServicePeerHandoff
    || payload.report
    || payload.workerExecution
    || payload.fakeTransport
    || payload.workerHandoff
    || payload.readOnlyProbe
    || payload.gate
    || payload.result;
  const id = target?.id || created?.credentialSyncId || created?.objectSyncId || created?.syncPlanId || created?.awxLaunchId || created?.fakeTransportId || created?.reportId || created?.handoffId || created?.probeId || created?.gateId || created?.snapshotId || created?.syncId || created?.applyId || action.actionId;
  const status = created?.status || created?.verdict || created?.allowed;
  return status ? `${action.label}: ${id} / ${status}` : `${action.label}: ${id}`;
}

function summarizeActionDetail(payload) {
  const awxPrepare = payload?.relayPeerAppendAwxPrepare;
  if (awxPrepare) {
    return JSON.stringify({
      status: awxPrepare.status,
      execution: awxPrepare.execution,
      boundary: awxPrepare.boundary,
      sessionId: awxPrepare.sessionId,
      jobId: awxPrepare.jobId,
      runner: awxPrepare.runner,
      workerJob: awxPrepare.workerJob,
      blockedReasons: awxPrepare.blockedReasons || [],
      nextActions: awxPrepare.nextActions || []
    }, null, 2);
  }
  const prepare = payload?.relayPeerAppendSshPrepare;
  if (prepare) {
    return JSON.stringify({
      status: prepare.status,
      execution: prepare.execution,
      boundary: prepare.boundary,
      sessionId: prepare.sessionId,
      jobId: prepare.jobId,
      runner: prepare.runner,
      workerJob: prepare.workerJob,
      blockedReasons: prepare.blockedReasons || [],
      nextActions: prepare.nextActions || []
    }, null, 2);
  }
  const domesticWgMaterialize = payload?.domesticWgMaterialize;
  if (domesticWgMaterialize) {
    return JSON.stringify({
      status: domesticWgMaterialize.status,
      execution: domesticWgMaterialize.execution,
      boundary: domesticWgMaterialize.boundary,
      publicEndpoint: domesticWgMaterialize.publicEndpoint,
      rotate: domesticWgMaterialize.rotate,
      generated: domesticWgMaterialize.generated,
      endpointChanged: domesticWgMaterialize.endpointChanged,
      previousMaterialDigest: domesticWgMaterialize.previousMaterialDigest,
      materialDigest: domesticWgMaterialize.materialDigest,
      clientRefresh: domesticWgMaterialize.clientRefresh,
      fingerprints: domesticWgMaterialize.fingerprints,
      relay: domesticWgMaterialize.relay,
      artifact: domesticWgMaterialize.artifact,
      blockedReasons: domesticWgMaterialize.blockedReasons || [],
      nextActions: domesticWgMaterialize.nextActions || []
    }, null, 2);
  }
  const internalServicePeerHandoff = payload?.internalServicePeerHandoff;
  if (internalServicePeerHandoff) {
    return JSON.stringify({
      status: internalServicePeerHandoff.status,
      execution: internalServicePeerHandoff.execution,
      boundary: internalServicePeerHandoff.boundary,
      command: internalServicePeerHandoff.command,
      env: internalServicePeerHandoff.env,
      config: internalServicePeerHandoff.config,
      relay: internalServicePeerHandoff.relay,
      gates: internalServicePeerHandoff.gates,
      checks: internalServicePeerHandoff.checks || [],
      blockedReasons: internalServicePeerHandoff.blockedReasons || [],
      nextActions: internalServicePeerHandoff.nextActions || []
    }, null, 2);
  }
  const internalServicePeerHostRunnerEnsure = payload?.internalServicePeerHostRunnerEnsure;
  if (internalServicePeerHostRunnerEnsure) {
    return JSON.stringify({
      status: internalServicePeerHostRunnerEnsure.status,
      execution: internalServicePeerHostRunnerEnsure.execution,
      mode: internalServicePeerHostRunnerEnsure.mode,
      runnerUrl: internalServicePeerHostRunnerEnsure.runnerUrl,
      namespace: internalServicePeerHostRunnerEnsure.namespace,
      name: internalServicePeerHostRunnerEnsure.name,
      image: internalServicePeerHostRunnerEnsure.image,
      objects: internalServicePeerHostRunnerEnsure.objects || [],
      blockedReasons: internalServicePeerHostRunnerEnsure.blockedReasons || [],
      nextActions: internalServicePeerHostRunnerEnsure.nextActions || []
    }, null, 2);
  }
  const internalServicePeerApply = payload?.internalServicePeerApply;
  if (internalServicePeerApply) {
    return JSON.stringify({
      status: internalServicePeerApply.status,
      execution: internalServicePeerApply.execution,
      mode: internalServicePeerApply.mode,
      command: internalServicePeerApply.command,
      exitCode: internalServicePeerApply.exitCode,
      stdout: internalServicePeerApply.stdout,
      stderr: internalServicePeerApply.stderr,
      internalEgressApply: internalServicePeerApply.internalEgressApply ? {
        status: internalServicePeerApply.internalEgressApply.status,
        execution: internalServicePeerApply.internalEgressApply.execution,
        command: internalServicePeerApply.internalEgressApply.command,
        exitCode: internalServicePeerApply.internalEgressApply.exitCode,
        stdout: internalServicePeerApply.internalEgressApply.stdout,
        stderr: internalServicePeerApply.internalEgressApply.stderr,
        steps: internalServicePeerApply.internalEgressApply.steps || []
      } : null,
      wireGuardCoreApply: internalServicePeerApply.wireGuardCoreApply || null,
      blockedReasons: internalServicePeerApply.blockedReasons || []
    }, null, 2);
  }
  const relayPeerAppendSsh = payload?.relayPeerAppendSsh;
  if (relayPeerAppendSsh) {
    return JSON.stringify({
      status: relayPeerAppendSsh.status,
      execution: relayPeerAppendSsh.execution,
      boundary: relayPeerAppendSsh.boundary,
      mode: relayPeerAppendSsh.mode,
      command: relayPeerAppendSsh.command,
      homePeer: relayPeerAppendSsh.homePeer,
      domesticRelay: relayPeerAppendSsh.domesticRelay,
      gates: relayPeerAppendSsh.gates,
      blockedReasons: relayPeerAppendSsh.blockedReasons || [],
      nextActions: relayPeerAppendSsh.nextActions || []
    }, null, 2);
  }
  const relayPeerAppend = payload?.relayPeerAppend;
  if (relayPeerAppend) {
    return JSON.stringify({
      status: relayPeerAppend.status,
      execution: relayPeerAppend.execution,
      boundary: relayPeerAppend.boundary,
      mode: relayPeerAppend.mode,
      command: relayPeerAppend.command,
      homePeer: relayPeerAppend.homePeer,
      domesticRelay: relayPeerAppend.domesticRelay,
      gates: relayPeerAppend.gates,
      blockedReasons: relayPeerAppend.blockedReasons || [],
      nextActions: relayPeerAppend.nextActions || []
    }, null, 2);
  }
  const relayReadOnlyProbe = payload?.relayReadOnlyProbe;
  if (relayReadOnlyProbe) {
    return JSON.stringify({
      status: relayReadOnlyProbe.status,
      execution: relayReadOnlyProbe.execution,
      boundary: relayReadOnlyProbe.boundary,
      command: relayReadOnlyProbe.command,
      gates: relayReadOnlyProbe.gates,
      blockedReasons: relayReadOnlyProbe.blockedReasons || [],
      nextActions: relayReadOnlyProbe.nextActions || []
    }, null, 2);
  }
  const awxSyncPlan = payload?.awxSyncPlan;
  if (awxSyncPlan) {
    return JSON.stringify({
      status: awxSyncPlan.status,
      execution: awxSyncPlan.execution,
      boundary: awxSyncPlan.boundary,
      providerId: awxSyncPlan.providerId,
      inventory: awxSyncPlan.inventory,
      inventoryHost: awxSyncPlan.inventoryHost,
      credential: awxSyncPlan.credential,
      jobTemplate: awxSyncPlan.jobTemplate,
      requiredPlaybook: awxSyncPlan.requiredPlaybook,
      objects: awxSyncPlan.objects,
      blockedReasons: awxSyncPlan.blockedReasons || [],
      warnings: awxSyncPlan.warnings || [],
      nextActions: awxSyncPlan.nextActions || []
    }, null, 2);
  }
  const awxCredentialSync = payload?.awxCredentialSync;
  if (awxCredentialSync) {
    return JSON.stringify({
      status: awxCredentialSync.status,
      execution: awxCredentialSync.execution,
      boundary: awxCredentialSync.boundary,
      providerId: awxCredentialSync.providerId,
      targetKind: awxCredentialSync.targetKind,
      organization: awxCredentialSync.organization,
      credential: awxCredentialSync.credential,
      sshProfileId: awxCredentialSync.sshProfileId,
      sshUser: awxCredentialSync.sshUser,
      identityFile: awxCredentialSync.identityFile,
      operations: awxCredentialSync.operations || [],
      blockedReasons: awxCredentialSync.blockedReasons || [],
      warnings: awxCredentialSync.warnings || [],
      nextActions: awxCredentialSync.nextActions || []
    }, null, 2);
  }
  const awxObjectSync = payload?.awxObjectSync;
  if (awxObjectSync) {
    return JSON.stringify({
      status: awxObjectSync.status,
      execution: awxObjectSync.execution,
      boundary: awxObjectSync.boundary,
      providerId: awxObjectSync.providerId,
      inventory: awxObjectSync.inventory,
      inventoryHost: awxObjectSync.inventoryHost,
      credential: awxObjectSync.credential,
      jobTemplate: awxObjectSync.jobTemplate,
      operations: awxObjectSync.operations || [],
      blockedReasons: awxObjectSync.blockedReasons || [],
      warnings: awxObjectSync.warnings || [],
      nextActions: awxObjectSync.nextActions || []
    }, null, 2);
  }
  const awxLaunch = payload?.awxLaunch;
  if (awxLaunch) {
    return JSON.stringify({
      status: awxLaunch.status,
      execution: awxLaunch.execution,
      boundary: awxLaunch.boundary,
      awxJobId: awxLaunch.awxJobId,
      awxJobStatus: awxLaunch.awxJobStatus,
      blockedReasons: awxLaunch.blockedReasons || [],
      nextActions: awxLaunch.nextActions || []
    }, null, 2);
  }
  const probe = payload?.readOnlyProbe;
  if (probe) {
    return JSON.stringify({
      status: probe.status,
      execution: probe.execution,
      boundary: probe.boundary,
      command: probe.command,
      blockedReasons: probe.blockedReasons || [],
      nextActions: probe.nextActions || []
    }, null, 2);
  }
  const handoff = payload?.workerHandoff;
  if (handoff) {
    return JSON.stringify({
      status: handoff.status,
      execution: handoff.execution,
      command: handoff.command,
      blockedReasons: handoff.blockedReasons || [],
      nextActions: handoff.nextActions || []
    }, null, 2);
  }
  const gate = payload?.gate;
  if (gate?.gateFailures?.length) {
    return JSON.stringify({
      verdict: gate.verdict,
      gateFailures: gate.gateFailures,
      sshProfile: gate.sshProfile
    }, null, 2);
  }
  return null;
}

function actionPayloadTarget(payload) {
  const targets = [
    { object: payload?.report, kind: 'worker-report', key: 'reportId' },
    { object: payload?.rollbackReport, kind: 'rollback-report', key: 'rollbackReportId' },
    { object: payload?.rollbackExecution, kind: 'rollback-execution', key: 'rollbackExecutionId' },
    { object: payload?.job, kind: 'worker-job', key: 'jobId' },
    { object: payload?.session, kind: 'runner-session', key: 'sessionId' },
    { object: payload?.execution, kind: 'execution', key: 'runId' },
    { object: payload?.plan, kind: 'plan', key: 'planId' }
  ];
  for (const target of targets) {
    const id = target.object?.[target.key];
    if (id) return { ...target, id };
  }
  return null;
}

function sameAction(a, b) {
  return a.actionId === b.actionId && a.path === b.path;
}

function formatJson(value) {
  return JSON.stringify(value, null, 2);
}

function mxH2iTopologyGraph(leases, products = []) {
  const viewport = mxH2iTopologyWindow(leases);
  const productById = new Map(asArray(products)
    .filter((product) => product?.productId)
    .map((product) => [String(product.productId).trim().toLowerCase(), product]));
  const productIds = [...new Set([
    ...productById.keys(),
    ...asArray(leases).map(mxH2iTopologyProductId).filter(Boolean)
  ])].sort();
  const nodes = [];
  const laneGap = Math.max(2.4, Math.min(4, 8 / Math.max(productIds.length, 1)));
  const laneY = (productIndex) => ((productIds.length - 1) / 2 - productIndex) * laneGap;
  const groupOffset = { employee: 0.78, feishu: 0, anonymous: -0.78 };
  for (const [productIndex, productId] of productIds.entries()) {
    const productLeases = asArray(leases).filter((lease) => mxH2iTopologyProductId(lease) === productId);
    const productViewport = mxH2iTopologyWindow(productLeases, { ...state.mxH2iTopologyView, page: 1 });
    const product = productById.get(productId) || { productId, displayName: productId, serviceVip: '' };
    nodes.push({
      id: `product:${productId}`,
      kind: 'product',
      productId,
      label: product.serviceVip ? String(product.serviceVip).split('.').pop() || 'VIP' : 'VIP',
      name: product.displayName || productId,
      serviceVip: product.serviceVip || '',
      position: [1.15, laneY(productIndex), 0]
    });
    for (const group of ['employee', 'feishu', 'anonymous']) {
      const count = productViewport.matched.groups[group];
      if (!count) continue;
      nodes.push({
        id: mxH2iTopologyGroupNodeId(productId, group),
        kind: `${group}-group`,
        group,
        productId,
        label: String(count),
        name: `${product.displayName || productId} · ${mxH2iTopologyGroupLabel(group)}`,
        position: [-1.35, laneY(productIndex) + groupOffset[group], 0],
        aggregateCount: count,
        machineCount: productViewport.matched.groupMachines[group]
      });
    }
    for (const group of ['employee', 'feishu', 'anonymous']) {
      const clients = viewport.rows.filter((lease) => (
        mxH2iTopologyProductId(lease) === productId && mxH2iTopologyLeaseGroup(lease) === group
      ));
      const columns = Math.min(8, Math.max(1, Math.ceil(Math.sqrt(clients.length * 1.6))));
      const rows = Math.ceil(clients.length / columns);
      clients.forEach((lease, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const leaseKey = mxH2iLeaseDrawerKey(lease);
        nodes.push({
          id: mxH2iTopologyClientNodeId(lease),
          kind: group,
          group,
          productId,
          label: String(lease.leaseIp || 'C').split('.').pop() || 'C',
          name: mxH2iLeaseDevice(lease),
          position: [
            -5.8 + column * 0.48,
            laneY(productIndex) + groupOffset[group] + (row - (rows - 1) / 2) * 0.36,
            (column % 2 ? -0.28 : 0.28)
          ],
          leaseKey,
          lease
        });
      });
    }
  }
  nodes.push(
    { id: 'domestic', kind: 'domestic', label: 'D', name: 'Domestic', position: [2.15, 0.45, 0] },
    { id: 'internal', kind: 'internal', label: 'I', name: 'Internal', position: [5.25, -0.25, 0] }
  );
  return {
    nodes,
    links: [
      ...nodes.filter((node) => node.lease).map((node) => ({
        from: node.id,
        to: mxH2iTopologyGroupNodeId(node.productId, node.group),
        kind: node.group
      })),
      ...nodes.filter((node) => Number.isFinite(node.aggregateCount)).map((node) => ({
        from: node.id,
        to: `product:${node.productId}`,
        kind: node.group
      })),
      ...productIds.map((productId) => ({ from: `product:${productId}`, to: 'domestic', kind: 'product' })),
      { from: 'domestic', to: 'internal', kind: 'internal' }
    ],
    viewport
  };
}

function mxH2iTopologyColor(kind, theme = topologyTheme()) {
  if (kind === 'employee' || kind === 'employee-group') return theme.info;
  if (kind === 'feishu' || kind === 'feishu-group') return theme.warning;
  if (kind === 'anonymous' || kind === 'anonymous-group') return theme.archetype;
  if (kind === 'product') return theme.primary;
  if (kind === 'domestic') return theme.success;
  return theme.primary;
}

function initMxH2iTopology(root, leases, options = {}) {
  const canvas = root?.querySelector?.('[data-mx-h2i-topology-canvas]');
  const status = root?.querySelector?.('[data-mx-h2i-topology-status]');
  if (!canvas || !canvas.isConnected) return;
  disposeMxH2iTopology();
  let instance = null;
  let renderer = null;
  let scene = null;
  try {
    const theme = topologyTheme();
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(theme.canvas, 0);
    scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 3.7, 13.5);
    camera.lookAt(0, 0, 0);
    const sceneRoot = new THREE.Group();
    scene.add(sceneRoot);
    scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(2, 4, 5);
    scene.add(key);

    const graph = mxH2iTopologyGraph(leases, options.products || (options.product ? [options.product] : []));
    const nodes = new Map();
    const labels = [];
    const raycastTargets = [];
    for (const spec of graph.nodes) {
      const color = mxH2iTopologyColor(spec.kind, theme);
      const isClient = Boolean(spec.lease);
      const isAggregate = Number.isFinite(spec.aggregateCount);
      const radius = isClient ? 0.19 : isAggregate ? 0.38 : 0.48;
      const group = new THREE.Group();
      group.position.set(...spec.position);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(radius, isClient ? 16 : 22, isClient ? 12 : 16),
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.3,
          metalness: 0.28,
          emissive: color,
          emissiveIntensity: 0.18
        })
      );
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.62, isClient ? 16 : 22, isClient ? 12 : 16),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.11, depthWrite: false })
      );
      const label = createTopologyLabel(spec.label, spec.name, theme);
      label.position.set(0, isClient ? -0.46 : -0.84, 0);
      label.scale.multiplyScalar(isClient ? 0.58 : 0.92);
      label.visible = state.mxH2iTopologyView.labelsVisible;
      group.add(halo, sphere, label);
      group.userData = { id: spec.id, kind: spec.kind, spec, sphere, halo, label, visualScale: 1 };
      sphere.userData.topologyNodeId = spec.id;
      sceneRoot.add(group);
      nodes.set(spec.id, group);
      labels.push(label);
      raycastTargets.push(sphere);
    }

    const links = graph.links.map((spec) => {
      const link = createTopologyLink(
        nodes.get(spec.from),
        nodes.get(spec.to),
        mxH2iTopologyColor(spec.kind, theme)
      );
      link.spec = spec;
      for (const particle of link.particles) particle.visible = false;
      return link;
    });
    for (const link of links) sceneRoot.add(link.group);

    const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
    instance = {
      renderer,
      scene,
      camera,
      root: sceneRoot,
      canvas,
      status,
      nodes,
      labels,
      links,
      graph,
      raycastTargets,
      raycaster: new THREE.Raycaster(),
      pointer: new THREE.Vector2(),
      tooltip: root.querySelector('[data-mx-h2i-topology-tooltip]'),
      product: options.product || null,
      onSelect: typeof options.onSelect === 'function' ? options.onSelect : null,
      onActivate: typeof options.onActivate === 'function' ? options.onActivate : null,
      selectedNodeId: null,
      hoverNodeId: null,
      trafficEvidenceBadge: null,
      controls: {
        target: new THREE.Vector3(0, 0, 0),
        radius: 13.8,
        theta: 0,
        phi: 1.3,
        drag: null
      },
      eventCleanup: [],
      animationFrameId: null,
      resizeObserver: null,
      resizeFallback: null,
      reducedMotionQuery,
      reducedMotion: reducedMotionQuery?.matches === true,
      visibilityHandler: null,
      motionHandler: null,
      disposed: false,
      lastWidth: 0,
      lastHeight: 0
    };
    state.mxH2iTopology = instance;
    instance.visibilityHandler = () => {
      if (!document.hidden) renderMxH2iTopologyFrame(instance, 0);
    };
    instance.motionHandler = () => {
      instance.reducedMotion = instance.reducedMotionQuery?.matches === true;
      if (instance.status) instance.status.textContent = instance.reducedMotion ? 'STATIC · REDUCED MOTION' : 'STATIC LEASE GRAPH';
      renderMxH2iTopologyFrame(instance, 0);
    };
    document.addEventListener('visibilitychange', instance.visibilityHandler);
    instance.reducedMotionQuery?.addEventListener?.('change', instance.motionHandler);
    if (typeof window.ResizeObserver === 'function') {
      instance.resizeObserver = new window.ResizeObserver(() => resizeMxH2iTopology(instance));
      instance.resizeObserver.observe(canvas.parentElement || canvas);
    } else {
      instance.resizeFallback = () => resizeMxH2iTopology(instance);
      window.addEventListener('resize', instance.resizeFallback);
    }
    resizeMxH2iTopology(instance);
    resetMxH2iTopologyCamera(instance);
    fitMxH2iTopologyCamera(instance);
    installMxH2iTopologyInteractions(instance);
    setMxH2iTopologyLabels(instance, state.mxH2iTopologyView.labelsVisible);
    setMxH2iTopologyNodeSelection(instance, state.mxH2iTopologyView.selectedNodeId);
    updateMxH2iTopologyTrafficEvidence(
      instance,
      mxH2iTopologyLeaseForNode(leases, state.mxH2iTopologyView.selectedNodeId)
    );
    renderMxH2iTopologyFrame(instance, 0);
    if (status) {
      status.textContent = instance.reducedMotion ? 'STATIC · REDUCED MOTION' : 'STATIC LEASE GRAPH';
      status.title = `${graph.viewport.rangeStart}-${graph.viewport.rangeEnd} of ${graph.viewport.filteredCount} matched static active lease records`;
    }
  } catch {
    if (instance) {
      disposeMxH2iTopologyInstance(instance);
      if (state.mxH2iTopology === instance) state.mxH2iTopology = null;
    } else if (renderer || scene) {
      disposeMxH2iTopologyInstance({ renderer, scene, animationFrameId: null, disposed: false });
    }
    canvas.hidden = true;
    if (status) {
      status.dataset.health = 'blocked';
      status.textContent = 'TABLE FALLBACK';
      status.title = 'WebGL unavailable; the topology and connection tables remain available.';
    }
  }
}

function updateMxH2iTopologyCamera(instance = state.mxH2iTopology) {
  if (!instance || instance.disposed) return;
  const controls = instance.controls;
  controls.radius = THREE.MathUtils.clamp(controls.radius, 4.5, 32);
  controls.phi = THREE.MathUtils.clamp(controls.phi, 0.22, Math.PI - 0.22);
  const sinPhi = Math.sin(controls.phi);
  instance.camera.position.set(
    controls.target.x + controls.radius * sinPhi * Math.sin(controls.theta),
    controls.target.y + controls.radius * Math.cos(controls.phi),
    controls.target.z + controls.radius * sinPhi * Math.cos(controls.theta)
  );
  instance.camera.lookAt(controls.target);
  renderMxH2iTopologyFrame(instance, 0);
}

function resetMxH2iTopologyCamera(instance = state.mxH2iTopology) {
  if (!instance || instance.disposed) return;
  instance.controls.target.set(0, 0, 0);
  instance.controls.radius = 13.8;
  instance.controls.theta = 0;
  instance.controls.phi = 1.3;
  updateMxH2iTopologyCamera(instance);
}

function fitMxH2iTopologyCamera(instance = state.mxH2iTopology) {
  if (!instance || instance.disposed) return;
  const bounds = new THREE.Box3().setFromObject(instance.root);
  if (bounds.isEmpty()) {
    resetMxH2iTopologyCamera(instance);
    return;
  }
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const verticalFov = THREE.MathUtils.degToRad(instance.camera.fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * Math.max(instance.camera.aspect, 0.1));
  const limitingFov = Math.min(verticalFov, horizontalFov);
  instance.controls.target.copy(sphere.center);
  instance.controls.radius = THREE.MathUtils.clamp((sphere.radius / Math.sin(limitingFov / 2)) * 1.12, 7.5, 28);
  instance.controls.theta = 0;
  instance.controls.phi = 1.3;
  updateMxH2iTopologyCamera(instance);
}

function setMxH2iTopologyLabels(instance = state.mxH2iTopology, visible = true) {
  if (!instance || instance.disposed) return;
  for (const label of instance.labels || []) label.visible = visible;
  renderMxH2iTopologyFrame(instance, 0);
}

function mxH2iTopologyTrafficEvidenceDescriptor(lease) {
  const trafficState = mxH2iTrafficHistoryForLease(lease);
  if (!trafficState) return { tone: 'muted', primary: 'Stored traffic snapshot not loaded', secondary: 'Select node to load once', detail: 'Domestic history · no polling', shared: false };
  if (trafficState.loading) return { tone: 'muted', primary: 'Loading stored traffic snapshots…', secondary: 'One history request', detail: 'Domestic history · no polling', shared: false };
  if (trafficState.error) return { tone: 'muted', primary: 'Traffic snapshot unavailable', secondary: 'History request failed', detail: 'No rate inferred', shared: false };
  const history = trafficState.history;
  const samples = asArray(history?.samples);
  const latest = mxH2iTrafficHistoryLatestSample(history);
  if (!history || !latest) return { tone: 'muted', primary: 'No stored traffic snapshot', secondary: 'Rate pending', detail: 'Domestic scheduled sampler', shared: false };
  const shared = latest.attribution === 'shared-peer';
  const rateAvailable = history.stale === false
    && latest.status === 'observed'
    && latest.peerConfigured === 'yes'
    && Number.isFinite(latest.relayRxBytesPerSecond)
    && Number.isFinite(latest.relayTxBytesPerSecond);
  let primary = 'Interval rate unavailable';
  if (history.stale) primary = 'Snapshot stale · rate hidden';
  else if (latest.status === 'failed') primary = 'Snapshot failed · rate unavailable';
  else if (samples.length === 1 && !rateAvailable) primary = '1 sample / rate pending';
  else if (rateAvailable) primary = `↓ TX ${mxH2iByteRate(latest.relayTxBytesPerSecond)} · ↑ RX ${mxH2iByteRate(latest.relayRxBytesPerSecond)} · ${mxH2iTrafficWindowLabel(latest.rateWindowSeconds)}`;
  return {
    tone: rateAvailable ? 'fresh' : 'muted',
    primary,
    secondary: `WG handshake ${mxH2iDomesticHandshake(latest.latestHandshakeEpoch)} · sampled ${formatTime(latest.observedAt)}`,
    detail: shared ? `shared WG peer aggregate · ${latest.sharedLeaseCount} leases` : 'exact lease peer · Domestic interval estimate',
    shared
  };
}

function createMxH2iTopologyTrafficEvidenceBadge(descriptor, theme = topologyTheme()) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 168;
  const context = canvas.getContext('2d');
  const fresh = descriptor.tone === 'fresh';
  function paint(theme) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = theme.canvas;
    context.fillRect(3, 3, canvas.width - 6, canvas.height - 6);
    context.strokeStyle = fresh ? theme.primary : theme.textSoft;
    context.lineWidth = 4;
    context.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.fillStyle = fresh ? theme.primary : theme.text;
    context.font = '700 29px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    context.fillText(String(descriptor.primary).slice(0, 64), 24, 42, 720);
    context.fillStyle = theme.text;
    context.font = '600 21px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    context.fillText(String(descriptor.secondary).slice(0, 88), 24, 92, 720);
    context.fillStyle = theme.textSoft;
    context.font = '500 19px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    context.fillText(String(descriptor.detail).slice(0, 88), 24, 132, 720);
  }
  paint(theme);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false
  }));
  sprite.scale.set(4.8, 1.05, 1);
  sprite.renderOrder = 20;
  sprite.userData.updateTheme = theme => { paint(theme); texture.needsUpdate = true; };
  return sprite;
}

function disposeMxH2iTopologyTrafficEvidence(instance) {
  const badge = instance?.trafficEvidenceBadge;
  if (!badge) return;
  badge.parent?.remove?.(badge);
  badge.material?.map?.dispose?.();
  badge.material?.dispose?.();
  instance.trafficEvidenceBadge = null;
}

function updateMxH2iTopologyTrafficEvidence(instance = state.mxH2iTopology, lease = null) {
  if (!instance || instance.disposed) return;
  disposeMxH2iTopologyTrafficEvidence(instance);
  if (!lease || mxH2iTopologyClientNodeId(lease) !== instance.selectedNodeId) {
    renderMxH2iTopologyFrame(instance, 0);
    return;
  }
  const descriptor = mxH2iTopologyTrafficEvidenceDescriptor(lease);
  const clientNodeId = mxH2iTopologyClientNodeId(lease);
  const groupNodeId = mxH2iTopologyGroupNodeId(mxH2iTopologyProductId(lease), mxH2iTopologyLeaseGroup(lease));
  const link = instance.links.find((item) => item.spec.from === clientNodeId && item.spec.to === groupNodeId);
  if (!link) {
    renderMxH2iTopologyFrame(instance, 0);
    return;
  }
  const badge = createMxH2iTopologyTrafficEvidenceBadge(descriptor);
  const position = link.curve.getPoint(0.52);
  badge.position.copy(position);
  badge.position.y += 0.48;
  badge.position.z += 0.64;
  instance.root.add(badge);
  instance.trafficEvidenceBadge = badge;
  renderMxH2iTopologyFrame(instance, 0);
}

function applyMxH2iTopologyHighlight(instance = state.mxH2iTopology) {
  if (!instance || instance.disposed) return;
  const selected = instance.nodes.get(instance.selectedNodeId) || null;
  const pathNodes = new Set(selected ? [selected.userData.id] : []);
  const pathLinks = new Set();
  if (selected) {
    let cursor = selected.userData.id;
    while (cursor && cursor !== 'internal') {
      const next = instance.graph.links.find((link) => link.from === cursor);
      if (!next) break;
      pathLinks.add(`${next.from}->${next.to}`);
      pathNodes.add(next.to);
      cursor = next.to;
    }
  }
  for (const node of instance.nodes.values()) {
    const selectedNode = node.userData.id === instance.selectedNodeId;
    const hoveredNode = node.userData.id === instance.hoverNodeId;
    const onPath = pathNodes.has(node.userData.id);
    node.userData.visualScale = selectedNode ? 1.34 : hoveredNode ? 1.18 : onPath ? 1.08 : 1;
    node.userData.sphere.material.emissiveIntensity = selectedNode ? 0.72 : hoveredNode ? 0.48 : onPath ? 0.32 : 0.18;
    node.userData.halo.material.opacity = selectedNode ? 0.34 : hoveredNode ? 0.24 : onPath ? 0.18 : selected ? 0.055 : 0.11;
  }
  for (const link of instance.links) {
    const onSelectedPath = !selected || pathLinks.has(`${link.spec.from}->${link.spec.to}`);
    link.line.material.opacity = selected ? (onSelectedPath ? 0.94 : 0.08) : 0.4;
  }
  renderMxH2iTopologyFrame(instance, 0);
}

function setMxH2iTopologyNodeSelection(instance = state.mxH2iTopology, nodeId = null) {
  if (!instance || instance.disposed) return;
  const normalized = String(nodeId || '').trim();
  instance.selectedNodeId = instance.nodes.has(normalized) ? normalized : null;
  applyMxH2iTopologyHighlight(instance);
}

function mxH2iTopologyNodeAtPointer(instance, event) {
  if (!instance || instance.disposed) return null;
  const rect = instance.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  instance.pointer.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );
  instance.raycaster.setFromCamera(instance.pointer, instance.camera);
  const intersection = instance.raycaster.intersectObjects(instance.raycastTargets, false)[0];
  const nodeId = intersection?.object?.userData?.topologyNodeId;
  return nodeId ? instance.nodes.get(nodeId) || null : null;
}

function updateMxH2iTopologyTooltip(instance, node, event = null) {
  const tooltip = instance?.tooltip;
  if (!tooltip) return;
  const spec = node?.userData?.spec || null;
  const lease = node?.userData?.spec?.lease || null;
  if (!spec || !event) {
    tooltip.hidden = true;
    tooltip.innerHTML = '';
    return;
  }
  if (lease) {
    tooltip.innerHTML = `
      <strong>${escapeHtml(mxH2iLeaseSubject(lease))}</strong>
      <span>${escapeHtml([mxH2iTopologyGroupLabel(mxH2iTopologyLeaseGroup(lease)), mxH2iLeaseAuditIdentity(lease), lease.productId].filter(Boolean).join(' · '))}</span>
      <small>${escapeHtml(lease.leaseIp || 'assigned IP not recorded')} · source ${escapeHtml(mxH2iLeaseSourceIp(lease))}</small>
      <small>${escapeHtml(mxH2iLeaseDevice(lease))} · ${escapeHtml(mxH2iLeasePlatform(lease))}</small>
      <small>Online/location/logs: not observed or not collected</small>
    `;
  } else if (Number.isFinite(spec.aggregateCount)) {
    tooltip.innerHTML = `
      <strong>${escapeHtml(spec.name)}</strong>
      <span>Identity aggregate · ${escapeHtml(String(spec.aggregateCount))} matched lease records</span>
      <small>${escapeHtml(String(spec.machineCount || 0))} matched device identities (best effort)</small>
      <small>Online/location/logs: not collected for this aggregate</small>
    `;
  } else if (spec.kind === 'product') {
    tooltip.innerHTML = `
      <strong>${escapeHtml(spec.name)}</strong>
      <span>Standalone ProductNetwork · ${escapeHtml(spec.productId)}</span>
      <small>Product-level VIP ${escapeHtml(spec.serviceVip || 'not recorded')} · not a client lease IP</small>
      <small>Select to isolate this product; other products remain unchanged</small>
    `;
  } else {
    const domestic = spec.id === 'domestic';
    const address = domestic
      ? instance.product?.domesticGatewayIp || MX_DOMESTIC_RELAY_IP
      : instance.product?.internalControlIp || MX_INTERNAL_DNS_IP;
    tooltip.innerHTML = `
      <strong>${escapeHtml(spec.name)}</strong>
      <span>${domestic ? 'Relay path' : 'Control / service plane'} · ${escapeHtml(address)}</span>
      <small>Configured topology role; runtime reachability is not collected</small>
      <small>Traffic/location/logs: not collected</small>
    `;
  }
  const stageRect = instance.canvas.parentElement?.getBoundingClientRect() || instance.canvas.getBoundingClientRect();
  tooltip.style.left = `${Math.max(10, Math.min(event.clientX - stageRect.left + 14, stageRect.width - 260))}px`;
  tooltip.style.top = `${Math.max(10, Math.min(event.clientY - stageRect.top + 14, stageRect.height - 132))}px`;
  tooltip.hidden = false;
}

function setMxH2iTopologyHover(instance, node, event = null) {
  if (!instance || instance.disposed) return;
  const nextNodeId = node?.userData?.id || null;
  if (instance.hoverNodeId !== nextNodeId) {
    instance.hoverNodeId = nextNodeId;
    instance.canvas.style.cursor = nextNodeId ? 'pointer' : 'grab';
    applyMxH2iTopologyHighlight(instance);
  }
  updateMxH2iTopologyTooltip(instance, node, event);
}

function panMxH2iTopologyCamera(instance, deltaX, deltaY) {
  const direction = new THREE.Vector3();
  instance.camera.getWorldDirection(direction);
  const right = new THREE.Vector3().crossVectors(direction, instance.camera.up).normalize();
  const up = new THREE.Vector3().crossVectors(right, direction).normalize();
  const scale = instance.controls.radius * 0.0018;
  instance.controls.target.addScaledVector(right, -deltaX * scale);
  instance.controls.target.addScaledVector(up, deltaY * scale);
  updateMxH2iTopologyCamera(instance);
}

function listenMxH2iTopology(instance, target, type, handler, options) {
  target.addEventListener(type, handler, options);
  instance.eventCleanup.push(() => target.removeEventListener(type, handler, options));
}

function mxH2iTopologyDragExceededThreshold(drag, clientX, clientY) {
  return Math.hypot(clientX - drag.startX, clientY - drag.startY) > 2;
}

function installMxH2iTopologyInteractions(instance) {
  const canvas = instance.canvas;
  const controls = instance.controls;
  const pointerDown = (event) => {
    if (![0, 1, 2].includes(event.button)) return;
    controls.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      mode: event.shiftKey || event.button === 1 || event.button === 2 ? 'pan' : 'rotate'
    };
    canvas.setPointerCapture?.(event.pointerId);
    canvas.style.cursor = controls.drag.mode === 'pan' ? 'move' : 'grabbing';
    updateMxH2iTopologyTooltip(instance, null);
  };
  const pointerMove = (event) => {
    const drag = controls.drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      setMxH2iTopologyHover(instance, mxH2iTopologyNodeAtPointer(instance, event), event);
      return;
    }
    const deltaX = event.clientX - drag.x;
    const deltaY = event.clientY - drag.y;
    if (mxH2iTopologyDragExceededThreshold(drag, event.clientX, event.clientY)) drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.mode === 'pan') {
      panMxH2iTopologyCamera(instance, deltaX, deltaY);
    } else {
      controls.theta -= deltaX * 0.008;
      controls.phi += deltaY * 0.008;
      updateMxH2iTopologyCamera(instance);
    }
  };
  const pointerUp = (event, allowSelection = true) => {
    const drag = controls.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (allowSelection && !drag.moved && event.button === 0) {
      const node = mxH2iTopologyNodeAtPointer(instance, event);
      const nodeId = node?.userData?.id || null;
      if (nodeId) instance.onSelect?.(nodeId);
    }
    canvas.releasePointerCapture?.(event.pointerId);
    controls.drag = null;
    canvas.style.cursor = instance.hoverNodeId ? 'pointer' : 'grab';
  };
  const wheel = (event) => {
    event.preventDefault();
    controls.radius *= Math.exp(event.deltaY * 0.0012);
    updateMxH2iTopologyCamera(instance);
  };
  const keydown = (event) => {
    const step = event.shiftKey ? 0.34 : 0.12;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (event.shiftKey) panMxH2iTopologyCamera(instance, event.key === 'ArrowLeft' ? 28 : -28, 0);
      else {
        controls.theta += event.key === 'ArrowLeft' ? step : -step;
        updateMxH2iTopologyCamera(instance);
      }
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (event.shiftKey) panMxH2iTopologyCamera(instance, 0, event.key === 'ArrowUp' ? 28 : -28);
      else {
        controls.phi += event.key === 'ArrowUp' ? -step : step;
        updateMxH2iTopologyCamera(instance);
      }
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      controls.radius *= 0.86;
      updateMxH2iTopologyCamera(instance);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      controls.radius *= 1.16;
      updateMxH2iTopologyCamera(instance);
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
      resetMxH2iTopologyCamera(instance);
    } else if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      fitMxH2iTopologyCamera(instance);
    } else if (event.key === 'Enter') {
      const selected = instance.nodes.get(instance.selectedNodeId);
      const nodeId = selected?.userData?.id;
      if (nodeId) {
        event.preventDefault();
        instance.onActivate?.(nodeId, canvas);
      }
    }
  };
  listenMxH2iTopology(instance, canvas, 'pointerdown', pointerDown);
  listenMxH2iTopology(instance, canvas, 'pointermove', pointerMove);
  listenMxH2iTopology(instance, canvas, 'pointerup', pointerUp);
  listenMxH2iTopology(instance, canvas, 'pointercancel', (event) => pointerUp(event, false));
  listenMxH2iTopology(instance, canvas, 'pointerleave', () => {
    if (!controls.drag) setMxH2iTopologyHover(instance, null);
  });
  listenMxH2iTopology(instance, canvas, 'wheel', wheel, { passive: false });
  listenMxH2iTopology(instance, canvas, 'keydown', keydown);
  listenMxH2iTopology(instance, canvas, 'contextmenu', (event) => event.preventDefault());
  listenMxH2iTopology(instance, canvas, 'dblclick', (event) => {
    const node = mxH2iTopologyNodeAtPointer(instance, event);
    const nodeId = node?.userData?.id;
    if (nodeId) instance.onActivate?.(nodeId, canvas);
  });
  canvas.style.cursor = 'grab';
}

function renderMxH2iTopologyFrame(instance, elapsed = 0) {
  if (!instance || instance.disposed) return;
  instance.root.rotation.y = 0;
  for (const node of instance.nodes.values()) {
    node.scale.setScalar(node.userData.visualScale || 1);
  }
  instance.renderer.render(instance.scene, instance.camera);
}

function resizeMxH2iTopology(instance = state.mxH2iTopology) {
  if (!instance || instance.disposed || !instance.canvas.isConnected) return;
  const rect = instance.canvas.getBoundingClientRect();
  const width = Math.floor(rect.width);
  const height = Math.floor(rect.height);
  if (width <= 0 || height <= 0) return;
  if (width !== instance.lastWidth || height !== instance.lastHeight) {
    instance.lastWidth = width;
    instance.lastHeight = height;
    instance.renderer.setSize(width, height, false);
    instance.camera.aspect = width / height;
    instance.camera.updateProjectionMatrix();
  }
  if (instance.animationFrameId === null) renderMxH2iTopologyFrame(instance, 0);
}

function disposeMxH2iTopologyInstance(instance) {
  if (!instance || instance.disposed) return;
  instance.disposed = true;
  if (instance.animationFrameId !== null) cancelAnimationFrame(instance.animationFrameId);
  instance.animationFrameId = null;
  for (const cleanup of instance.eventCleanup || []) cleanup();
  instance.eventCleanup = [];
  instance.resizeObserver?.disconnect?.();
  if (instance.resizeFallback) window.removeEventListener('resize', instance.resizeFallback);
  if (instance.visibilityHandler) document.removeEventListener('visibilitychange', instance.visibilityHandler);
  instance.reducedMotionQuery?.removeEventListener?.('change', instance.motionHandler);
  instance.scene?.traverse?.((object) => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose();
      }
      material.dispose?.();
    }
  });
  instance.renderer?.renderLists?.dispose?.();
  instance.renderer?.dispose?.();
  instance.renderer?.forceContextLoss?.();
}

function disposeMxH2iTopology() {
  if (state.mxH2iTopologyQueryTimer !== null) {
    clearTimeout(state.mxH2iTopologyQueryTimer);
    state.mxH2iTopologyQueryTimer = null;
  }
  const instance = state.mxH2iTopology;
  if (!instance) return;
  disposeMxH2iTopologyInstance(instance);
  if (state.mxH2iTopology === instance) state.mxH2iTopology = null;
}

function initTopologyScene() {
  if (!topologyCanvas || state.topology) return;
  try {
    const theme = topologyTheme();
    const renderer = new THREE.WebGLRenderer({
      canvas: topologyCanvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(theme.canvas, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 4.2, 12);
    camera.lookAt(0, 0, 0);

    const root = new THREE.Group();
    scene.add(root);

    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2, 4, 4);
    scene.add(key);

    const nodeSpecs = [
      { id: 'h', label: 'H', name: 'H Endpoint', position: [-5.2, -0.9, 0], color: theme.info },
      { id: 'domestic', label: 'D', name: 'Domestic', position: [-2.0, 0.7, 0.4], color: theme.success },
      { id: 'internal', label: 'I', name: 'Internal', position: [1.4, 0.1, -0.2], color: theme.primary },
      { id: 'oversea', label: 'O', name: 'Oversea', position: [4.9, 1.0, 0.2], color: theme.archetype }
    ];

    const nodes = new Map();
    for (const spec of nodeSpecs) {
      const group = new THREE.Group();
      group.position.set(...spec.position);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 40, 24),
        new THREE.MeshStandardMaterial({
          color: spec.color,
          roughness: 0.28,
          metalness: 0.34,
          emissive: spec.color,
          emissiveIntensity: 0.22
        })
      );
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.74, 40, 24),
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0.13,
          depthWrite: false
        })
      );
      const label = createTopologyLabel(spec.label, spec.name, theme);
      label.position.set(0, -0.9, 0);
      group.add(halo, sphere, label);
      group.userData = { id: spec.id, baseScale: 1, color: spec.color, sphere, halo };
      root.add(group);
      nodes.set(spec.id, group);
    }

    const links = [
      createTopologyLink(nodes.get('h'), nodes.get('domestic'), theme.info),
      createTopologyLink(nodes.get('domestic'), nodes.get('internal'), theme.primary),
      createTopologyLink(nodes.get('internal'), nodes.get('oversea'), theme.archetype)
    ];
    for (const link of links) root.add(link.group);

    const starField = createStarField(theme);
    root.add(starField);

    state.topology = {
      renderer,
      scene,
      camera,
      root,
      nodes,
      links,
      starField,
      focusNodeId: null,
      health: 'ready',
      lastWidth: 0,
      lastHeight: 0
    };

    window.addEventListener('resize', resizeTopology);
    resizeTopology();
    animateTopology();
  } catch {
    topologyCanvas.hidden = true;
  }
}

function createTopologyLink(fromNode, toNode, color) {
  const from = fromNode.position;
  const to = toNode.position;
  const mid = from.clone().lerp(to, 0.5);
  mid.y += 0.55;
  mid.z -= 0.25;
  const curve = new THREE.CatmullRomCurve3([from.clone(), mid, to.clone()]);
  const points = curve.getPoints(64);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.46
    })
  );
  const particles = [];
  for (let index = 0; index < 4; index += 1) {
    const particle = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 16, 12),
      new THREE.MeshBasicMaterial({ color })
    );
    particle.userData.offset = index / 4;
    particles.push(particle);
  }
  const group = new THREE.Group();
  group.add(line, ...particles);
  return { group, line, particles, curve, color };
}

function createTopologyLabel(letter, name, theme = topologyTheme()) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  function paint(theme) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = theme.text;
    context.font = '700 34px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    context.textAlign = 'center';
    context.fillText(letter, 128, 36);
    context.fillStyle = theme.textSoft;
    context.font = '500 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    context.fillText(name, 128, 68);
  }
  paint(theme);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  }));
  sprite.scale.set(1.9, 0.72, 1);
  sprite.userData.updateTheme = theme => { paint(theme); texture.needsUpdate = true; };
  return sprite;
}

function createStarField(theme = topologyTheme()) {
  const positions = [];
  for (let index = 0; index < 140; index += 1) {
    positions.push(
      (Math.random() - 0.5) * 13,
      (Math.random() - 0.5) * 5,
      -2 - Math.random() * 4
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: theme.info,
    size: 0.025,
    transparent: true,
    opacity: 0.55
  });
  return new THREE.Points(geometry, material);
}

function animateTopology() {
  const topology = state.topology;
  if (!topology) return;
  const elapsed = performance.now() / 1000;
  topology.root.rotation.y = Math.sin(elapsed * 0.18) * 0.08;
  topology.starField.rotation.z = elapsed * 0.012;
  for (const node of topology.nodes.values()) {
    const focused = topology.focusNodeId === node.userData.id;
    const pulse = 1 + Math.sin(elapsed * 2.5 + node.position.x) * 0.035;
    const target = focused ? 1.22 : 1;
    node.scale.setScalar(target * pulse);
    node.userData.halo.material.opacity = focused ? 0.22 : 0.13;
  }
  for (const link of topology.links) {
    for (const particle of link.particles) {
      const t = (elapsed * 0.18 + particle.userData.offset) % 1;
      particle.position.copy(link.curve.getPointAt(t));
    }
  }
  topology.renderer.render(topology.scene, topology.camera);
  requestAnimationFrame(animateTopology);
}

function resizeTopology() {
  const topology = state.topology;
  if (!topology || !topologyCanvas) return;
  const rect = topologyCanvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  if (width === topology.lastWidth && height === topology.lastHeight) return;
  topology.lastWidth = width;
  topology.lastHeight = height;
  topology.renderer.setSize(width, height, false);
  topology.camera.aspect = width / height;
  topology.camera.updateProjectionMatrix();
}

function updateTopologyFromPipelines(pipelines) {
  const topology = state.topology;
  if (!topology) return;
  const runtimeHealth = internalPeerRuntimeHealth();
  const domesticHealth = runtimeHealth || combinedHealth(pipelines.filter((pipeline) => pipeline.kind === 'domestic'));
  const overseaHealth = combinedHealth(pipelines.filter((pipeline) => pipeline.kind === 'oversea'));
  const internalHealth = runtimeHealth || combinedHealth(pipelines);
  const overallHealth = combinedHealthValues([domesticHealth, internalHealth, overseaHealth]);
  setTopologyNodeHealth('domestic', domesticHealth);
  setTopologyNodeHealth('internal', internalHealth);
  setTopologyNodeHealth('oversea', overseaHealth);
  setTopologyNodeHealth('h', overallHealth === 'failed' ? 'blocked' : 'ready');
  setTopologyLinkColor(0, overallHealth === 'failed' ? 'blocked' : domesticHealth);
  setTopologyLinkColor(1, internalHealth);
  setTopologyLinkColor(2, overseaHealth);
}

function focusTopologyNode(kind) {
  const topology = state.topology;
  if (!topology) return;
  topology.focusNodeId = kind === 'oversea' ? 'oversea' : 'domestic';
}

function setTopologyNodeHealth(nodeId, health) {
  const topology = state.topology;
  const node = topology?.nodes.get(nodeId);
  if (!node) return;
  const color = new THREE.Color(healthColor(health));
  node.userData.sphere.material.color.copy(color);
  node.userData.sphere.material.emissive.copy(color);
  node.userData.halo.material.color.copy(color);
}

function setTopologyLinkColor(index, health) {
  const topology = state.topology;
  const link = topology?.links[index];
  if (!link) return;
  const color = new THREE.Color(healthColor(health));
  link.line.material.color.copy(color);
  for (const particle of link.particles) {
    particle.material.color.copy(color);
  }
}

function combinedHealth(pipelines) {
  return combinedHealthValues(asArray(pipelines).map((pipeline) => pipeline.health));
}

function combinedHealthValues(values) {
  const normalized = asArray(values).map((value) => normalizeStageStatus(value));
  if (!normalized.length) return 'ready';
  if (normalized.includes('failed')) return 'failed';
  if (normalized.includes('rollback')) return 'rollback';
  if (normalized.includes('running')) return 'running';
  if (normalized.includes('passed')) return 'passed';
  if (normalized.includes('ready')) return 'ready';
  if (normalized.includes('blocked')) return 'blocked';
  return 'ready';
}

function healthColor(health) {
  const theme = topologyTheme();
  if (health === 'failed') return theme.danger;
  if (health === 'blocked') return theme.warning;
  if (health === 'rollback') return theme.archetype;
  if (health === 'running') return theme.info;
  if (health === 'passed') return theme.success;
  return theme.primary;
}

// Recolor existing graphics in place; theme changes never reload network observations.
function refreshTopologyTheme() {
  const theme = topologyTheme();
  for (const instance of [state.topology, state.mxH2iTopology]) {
    if (!instance || instance.disposed) continue;
    instance.renderer.setClearColor(theme.canvas, 0);
    instance.scene.traverse(object => object.userData.updateTheme?.(theme));
  }
  if (state.topology) {
    state.topology.starField.material.color.set(theme.info);
    updateTopologyFromPipelines(asArray(state.dashboard?.siteSlotPipelines));
  }
  const instance = state.mxH2iTopology;
  if (!instance || instance.disposed) return;
  for (const node of instance.nodes.values()) {
    const color = mxH2iTopologyColor(node.userData.kind, theme);
    node.userData.sphere.material.color.set(color);
    node.userData.sphere.material.emissive.set(color);
    node.userData.halo.material.color.set(color);
  }
  for (const link of instance.links) {
    const color = mxH2iTopologyColor(link.spec.kind, theme);
    link.line.material.color.set(color);
    for (const particle of link.particles) particle.material.color.set(color);
  }
  renderMxH2iTopologyFrame(instance, 0);
}

function topologyTheme() {
  return {
    canvas: cssColor('--mx-bg-workspace', '#1a1b23'),
    primary: cssColor('--mx-primary', '#2bf6d2'),
    info: cssColor('--mx-info', '#5e8eec'),
    success: cssColor('--mx-success', '#48bc77'),
    warning: cssColor('--mx-warning', '#f8d06c'),
    danger: cssColor('--mx-danger', '#ee6067'),
    archetype: cssColor('--mx-archetype', '#b974ff'),
    text: cssColor('--mx-text', '#e2e2e2'),
    textSoft: cssColor('--mx-text-soft', 'rgba(226,226,226,0.72)')
  };
}

function cssColor(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function formatCounts(counts) {
  if (!counts) return '0 objects';
  const total = Object.values(counts).reduce((sum, value) => sum + Number(value || 0), 0);
  return `${total} objects`;
}

function formatTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
