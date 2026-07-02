# 基于区块链的众筹系统

本项目参考 `lab7` 的 Hardhat + 静态前端 DApp 结构，实现期末大作业要求的众筹系统。

## 功能

- 项目创建：提交项目名称、描述、筹款目标金额和截止日期，合约为每个项目分配唯一 ID。
- 资金捐赠：用户向进行中的项目捐赠 ETH，合约记录捐赠者地址、捐赠金额和项目已筹金额。
- 项目展示：前端展示项目名称、描述、目标金额、已筹金额、剩余时间、状态和捐赠者列表。
- 筹款结束：到达截止时间后，任何人都可以调用 `endProject` 结束项目。
- 成功提款：达到或超过目标金额时，项目发起人可以提取合约中的剩余筹款。
- 失败退款：未达到目标金额时，捐赠者按捐赠占比取回未释放部分资金。

## 加分项

- 阶段性资金释放：项目筹资达到目标的 25% / 50% / 75% 时，发起人可以释放对应阶段资金；若项目最终失败，只退还未释放部分。
- 早期捐赠奖励：每个项目的前 10 位不同捐赠者会获得“早鸟奖励”标记，前端会在捐赠者列表中展示。

## 使用 conda 创建环境

```powershell
conda env create -f environment.yml
conda activate blockchain-crowdfunding
npm install
```

如果已经有 Node.js 环境，也可以直接执行 `npm install`。

## 编译和测试

```powershell
npm run compile
npm test
```

## 本地运行

打开第一个终端，启动 Hardhat 本地区块链：

```powershell
npm run node
```

打开第二个终端，部署合约到本地链：

```powershell
npm run deploy:local
```

部署脚本会自动把合约地址写入 `src/js/contract-address.js`。

继续在第二个终端启动前端：

```powershell
npm run dev
```

浏览器打开终端显示的 `Local` 地址。MetaMask 需要连接到 Hardhat 本地链：

- RPC URL: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Currency Symbol: `ETH`

可以从 `npm run node` 输出的测试账户中任选一个私钥导入 MetaMask，用于创建项目和捐赠。

## 主要合约函数

- `createProject(...)`：创建众筹项目。
- `donate(projectId)`：向项目捐赠 ETH。
- `endProject(projectId)`：截止时间到达后结束项目。
- `releaseMilestoneFunds(projectId)`：达到当前筹资阶段后，按 25% / 50% / 75% 释放部分资金给发起人。
- `withdrawCreatorFunds(projectId)`：项目成功结束后，发起人提取剩余资金。
- `claimRefund(projectId)`：项目失败结束后，捐赠者按比例取回未释放部分资金。
- `getNextMilestoneRelease(projectId)`：查询下一阶段可释放金额和里程碑比例。

## 主要文件

- `contracts/Crowdfunding.sol`：众筹智能合约。
- `test/Crowdfunding.js`：合约功能测试。
- `scripts/deploy.js`：部署合约并写入前端地址配置。
- `src/index.html`、`src/js/dapp.js`、`src/css/styles.css`：前端页面。
