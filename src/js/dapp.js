import { ethers } from "./ethers.min.js";
import { CONTRACT_ADDRESS } from "./contract-address.js";

const state = {
  provider: null,
  signer: null,
  account: "",
  contract: null
};

const els = {
  networkCanvas: document.getElementById("networkCanvas"),
  connectWallet: document.getElementById("connectWallet"),
  createProjectForm: document.getElementById("createProjectForm"),
  refreshProjects: document.getElementById("refreshProjects"),
  accountText: document.getElementById("accountText"),
  contractText: document.getElementById("contractText"),
  metricContract: document.getElementById("metricContract"),
  metricProjects: document.getElementById("metricProjects"),
  projectCountText: document.getElementById("projectCountText"),
  projects: document.getElementById("projects"),
  message: document.getElementById("message"),
  template: document.getElementById("projectTemplate")
};

function initReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach((item) => item.classList.add("visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.16 }
  );

  items.forEach((item) => observer.observe(item));
  requestAnimationFrame(() => {
    items.forEach((item) => {
      const rect = item.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        item.classList.add("visible");
      }
    });
  });
}

function initNetworkCanvas() {
  const canvas = els.networkCanvas;
  if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const context = canvas.getContext("2d");
  const points = [];
  let width = 0;
  let height = 0;
  let animationFrame = 0;
  let pointerX = 0.72;
  let pointerY = 0.34;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    points.length = 0;
    const count = Math.max(36, Math.floor(width / 28));
    for (let i = 0; i < count; i++) {
      points.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.22,
        r: 1.2 + Math.random() * 2.4
      });
    }
  }

  function draw() {
    context.clearRect(0, 0, width, height);

    const focusX = pointerX * width;
    const focusY = pointerY * height;
    points.forEach((point) => {
      point.x += point.vx;
      point.y += point.vy;
      if (point.x < 0 || point.x > width) point.vx *= -1;
      if (point.y < 0 || point.y > height) point.vy *= -1;
    });

    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i];
        const b = points[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance < 145) {
          const alpha = (1 - distance / 145) * 0.34;
          context.strokeStyle = `rgba(126, 225, 200, ${alpha})`;
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }
      }
    }

    points.forEach((point) => {
      const focusDistance = Math.hypot(point.x - focusX, point.y - focusY);
      const glow = Math.max(0, 1 - focusDistance / 260);
      context.fillStyle = `rgba(240, 178, 74, ${0.2 + glow * 0.45})`;
      context.beginPath();
      context.arc(point.x, point.y, point.r + glow * 2.8, 0, Math.PI * 2);
      context.fill();
    });

    animationFrame = requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", (event) => {
    pointerX = event.clientX / Math.max(window.innerWidth, 1);
    pointerY = event.clientY / Math.max(window.innerHeight, 1);
  });

  resize();
  draw();

  window.addEventListener("beforeunload", () => cancelAnimationFrame(animationFrame));
}

function shortAddress(address) {
  if (!address) return "未知";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function setMessage(text, isError = false) {
  els.message.textContent = text;
  els.message.classList.toggle("error", isError);
}

function formatEth(value) {
  return `${Number(ethers.formatEther(value)).toFixed(4)} ETH`;
}

function projectImage(project) {
  const text = `${project.name} ${project.description}`.toLowerCase();
  if (text.includes("太阳") || text.includes("solar") || text.includes("灯") || text.includes("energy")) {
    return "./assets/project-solar.png";
  }
  return "./assets/project-library.png";
}

function secondsLeft(deadline) {
  return Number(deadline) - Math.floor(Date.now() / 1000);
}

function formatRemaining(deadline, ended) {
  if (ended) return "已结束";
  const seconds = secondsLeft(deadline);
  if (seconds <= 0) return "可结束";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  return `${Math.max(minutes, 1)} 分钟`;
}

async function loadContract() {
  if (!CONTRACT_ADDRESS) {
    els.contractText.textContent = "请先运行 npm run deploy:local";
    return;
  }

  const response = await fetch("./Crowdfunding.sol/Crowdfunding.json");
  const artifact = await response.json();
  state.contract = new ethers.Contract(CONTRACT_ADDRESS, artifact.abi, state.signer);
  els.contractText.textContent = CONTRACT_ADDRESS;
  els.metricContract.textContent = shortAddress(CONTRACT_ADDRESS);
}

async function connectWallet() {
  if (!window.ethereum) {
    setMessage("未检测到 MetaMask，请安装或启用浏览器钱包。", true);
    return;
  }

  state.provider = new ethers.BrowserProvider(window.ethereum);
  await state.provider.send("eth_requestAccounts", []);
  state.signer = await state.provider.getSigner();
  state.account = await state.signer.getAddress();
  els.accountText.textContent = state.account;
  els.connectWallet.textContent = shortAddress(state.account);
  await loadContract();
  await renderProjects();
  setMessage("钱包已连接。");
}

function requireContract() {
  if (!state.contract) {
    setMessage("请先连接钱包并部署合约。", true);
    return false;
  }
  return true;
}

async function createProject(event) {
  event.preventDefault();
  if (!requireContract()) return;

  const name = document.getElementById("projectName").value.trim();
  const description = document.getElementById("projectDescription").value.trim();
  const goal = ethers.parseEther(document.getElementById("projectGoal").value);
  const deadlineInput = document.getElementById("projectDeadline").value;
  const deadline = Math.floor(new Date(deadlineInput).getTime() / 1000);

  if (deadline <= Math.floor(Date.now() / 1000)) {
    setMessage("截止时间必须晚于当前时间。", true);
    return;
  }

  setMessage("正在创建项目，请在钱包中确认交易...");
  const tx = await state.contract.createProject(name, description, goal, deadline);
  await tx.wait();
  els.createProjectForm.reset();
  setMessage("项目创建成功。");
  await renderProjects();
}

async function donate(projectId, amount) {
  if (!requireContract()) return;
  setMessage("正在提交捐赠交易...");
  const tx = await state.contract.donate(projectId, { value: ethers.parseEther(amount) });
  await tx.wait();
  setMessage("捐赠成功。");
  await renderProjects();
}

async function endProject(projectId) {
  if (!requireContract()) return;
  setMessage("正在结束项目...");
  const tx = await state.contract.endProject(projectId);
  await tx.wait();
  setMessage("项目状态已结算。");
  await renderProjects();
}

async function withdraw(projectId) {
  if (!requireContract()) return;
  setMessage("正在发起项目提款...");
  const tx = await state.contract.withdrawCreatorFunds(projectId);
  await tx.wait();
  setMessage("筹集资金已转给项目发起人。");
  await renderProjects();
}

async function releaseMilestone(projectId) {
  if (!requireContract()) return;
  setMessage("正在释放里程碑资金...");
  const tx = await state.contract.releaseMilestoneFunds(projectId);
  await tx.wait();
  setMessage("里程碑资金已释放给项目发起人。");
  await renderProjects();
}

async function claimRefund(projectId) {
  if (!requireContract()) return;
  setMessage("正在申请未释放部分退款...");
  const tx = await state.contract.claimRefund(projectId);
  await tx.wait();
  setMessage("未释放部分退款已完成。");
  await renderProjects();
}

function projectState(project) {
  if (!project.ended && secondsLeft(project.deadline) > 0) {
    return { text: "进行中", tone: "" };
  }
  if (!project.ended) {
    return { text: "待结算", tone: "warning" };
  }
  if (project.successful) {
    return { text: "成功", tone: "" };
  }
  return { text: "失败", tone: "danger" };
}

function renderDonations(list, donorListEl) {
  donorListEl.innerHTML = "";
  const activeDonations = list.filter((item) => item.amount > 0n);
  if (activeDonations.length === 0) {
    const li = document.createElement("li");
    li.textContent = "暂无捐赠记录";
    donorListEl.appendChild(li);
    return;
  }

  activeDonations.forEach((item) => {
    const li = document.createElement("li");
    const donor = document.createElement("span");
    const amount = document.createElement("strong");
    donor.textContent = shortAddress(item.donor);
    amount.textContent = formatEth(item.amount);
    li.append(donor, amount);
    if (item.earlyReward) {
      const badge = document.createElement("span");
      badge.className = "reward-badge";
      badge.textContent = "早鸟奖励";
      li.appendChild(badge);
    }
    donorListEl.appendChild(li);
  });
}

function bindCardActions(card, project) {
  const donateForm = card.querySelector(".donate-form");
  donateForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = donateForm.querySelector("input");
    await donate(project.id, input.value);
    input.value = "";
  });

  card.querySelector(".end-btn").addEventListener("click", () => safeRun(() => endProject(project.id)));
  card.querySelector(".milestone-btn").addEventListener("click", () => safeRun(() => releaseMilestone(project.id)));
  card.querySelector(".withdraw-btn").addEventListener("click", () => safeRun(() => withdraw(project.id)));
  card.querySelector(".refund-btn").addEventListener("click", () => safeRun(() => claimRefund(project.id)));
}

async function renderProject(project) {
  const donations = await state.contract.getDonations(project.id);
  const milestone = await state.contract.getNextMilestoneRelease(project.id);
  const node = els.template.content.cloneNode(true);
  const card = node.querySelector(".project-card");
  const status = projectState(project);
  const percent = project.goal === 0n ? 0 : Number((project.totalRaised * 10000n) / project.goal) / 100;

  card.querySelector(".project-id").textContent = `项目 #${project.id}`;
  card.querySelector(".project-image").src = projectImage(project);
  card.querySelector(".project-name").textContent = project.name;
  card.querySelector(".project-description").textContent = project.description;
  card.querySelector(".project-state").textContent = status.text;
  card.querySelector(".project-state").classList.toggle("warning", status.tone === "warning");
  card.querySelector(".project-state").classList.toggle("danger", status.tone === "danger");
  card.querySelector(".project-goal").textContent = formatEth(project.goal);
  card.querySelector(".project-raised").textContent = formatEth(project.totalRaised);
  card.querySelector(".project-time").textContent = formatRemaining(project.deadline, project.ended);
  card.querySelector(".project-creator").textContent = shortAddress(project.creator);
  card.querySelector(".project-released").textContent = formatEth(project.milestoneReleased);
  card.querySelector(".project-unreleased").textContent = formatEth(project.totalRaised - project.milestoneReleased);
  card.querySelector(".project-rewards").textContent = `${project.earlyRewardCount} / 10`;
  card.querySelector(".milestone-next").textContent =
    milestone[0] > 0n ? `下一阶段 ${milestone[1]}%，可释放 ${formatEth(milestone[0])}` : "暂无可释放资金";
  card.querySelector(".progress-bar span").style.width = `${Math.min(percent, 100)}%`;
  card.querySelector(".progress-text").textContent = `完成度 ${percent.toFixed(2)}%`;

  renderDonations(donations, card.querySelector(".donor-list"));
  bindCardActions(card, project);
  els.projects.appendChild(node);
}

async function renderProjects() {
  if (!state.contract) return;
  els.projects.innerHTML = "";
  const count = await state.contract.getProjectCount();
  els.projectCountText.textContent = count.toString();
  els.metricProjects.textContent = count.toString();

  if (count === 0n) {
    els.projects.innerHTML = '<p class="message">暂无项目，请先创建一个众筹项目。</p>';
    return;
  }

  for (let i = 0n; i < count; i++) {
    const project = await state.contract.getProject(i);
    await renderProject(project);
  }
}

async function safeRun(fn) {
  try {
    await fn();
  } catch (error) {
    const reason = error?.reason || error?.shortMessage || error?.message || "交易失败";
    setMessage(reason, true);
  }
}

els.connectWallet.addEventListener("click", () => safeRun(connectWallet));
els.createProjectForm.addEventListener("submit", (event) => safeRun(() => createProject(event)));
els.refreshProjects.addEventListener("click", () => safeRun(renderProjects));

if (window.ethereum) {
  window.ethereum.on("accountsChanged", () => safeRun(connectWallet));
}

els.contractText.textContent = CONTRACT_ADDRESS || "请先运行 npm run deploy:local";
initReveal();
initNetworkCanvas();
