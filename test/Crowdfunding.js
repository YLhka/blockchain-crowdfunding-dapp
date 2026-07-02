const { expect } = require("chai");
const { ethers } = require("hardhat");

async function latestTimestamp() {
  const block = await ethers.provider.getBlock("latest");
  return block.timestamp;
}

async function increaseTo(timestamp) {
  await ethers.provider.send("evm_setNextBlockTimestamp", [timestamp]);
  await ethers.provider.send("evm_mine");
}

describe("Crowdfunding", function () {
  async function deployFixture() {
    const [creator, donorA, donorB, donorC, donorD, donorE, donorF, donorG, donorH, donorI, donorJ, donorK] =
      await ethers.getSigners();
    const Crowdfunding = await ethers.getContractFactory("Crowdfunding");
    const crowdfunding = await Crowdfunding.deploy();
    return { crowdfunding, creator, donorA, donorB, donorC, donorD, donorE, donorF, donorG, donorH, donorI, donorJ, donorK };
  }

  it("creates a project with a unique id and stores its information", async function () {
    const { crowdfunding, creator } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    const goal = ethers.parseEther("5");

    await expect(crowdfunding.createProject("Open Lab", "Build a public lab", goal, deadline))
      .to.emit(crowdfunding, "ProjectCreated")
      .withArgs(0, creator.address, "Open Lab", goal, deadline);

    const project = await crowdfunding.getProject(0);
    expect(project.id).to.equal(0);
    expect(project.creator).to.equal(creator.address);
    expect(project.name).to.equal("Open Lab");
    expect(project.description).to.equal("Build a public lab");
    expect(project.goal).to.equal(goal);
    expect(project.deadline).to.equal(deadline);
    expect(await crowdfunding.getProjectCount()).to.equal(1);
  });

  it("accepts donations and updates totals and donor records", async function () {
    const { crowdfunding, donorA, donorB } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    await crowdfunding.createProject("Solar Road", "Community energy", ethers.parseEther("3"), deadline);

    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("1") });
    await crowdfunding.connect(donorB).donate(0, { value: ethers.parseEther("2") });
    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("0.5") });

    const project = await crowdfunding.getProject(0);
    expect(project.totalRaised).to.equal(ethers.parseEther("3.5"));
    expect(await crowdfunding.contributions(0, donorA.address)).to.equal(ethers.parseEther("1.5"));

    const donations = await crowdfunding.getDonations(0);
    expect(donations).to.have.lengthOf(2);
    expect(donations[0].donor).to.equal(donorA.address);
    expect(donations[0].amount).to.equal(ethers.parseEther("1.5"));
  });

  it("lets the creator withdraw when the project reaches its goal", async function () {
    const { crowdfunding, creator, donorA, donorB } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    await crowdfunding.createProject("Library DAO", "Fund books", ethers.parseEther("2"), deadline);
    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("1.2") });
    await crowdfunding.connect(donorB).donate(0, { value: ethers.parseEther("0.8") });

    await increaseTo(deadline);
    await expect(crowdfunding.endProject(0))
      .to.emit(crowdfunding, "ProjectEnded")
      .withArgs(0, true, ethers.parseEther("2"));

    await expect(crowdfunding.connect(creator).withdrawCreatorFunds(0)).to.changeEtherBalances(
      [crowdfunding, creator],
      [ethers.parseEther("-2"), ethers.parseEther("2")]
    );
  });

  it("lets donors claim refunds when the project misses its goal", async function () {
    const { crowdfunding, donorA, donorB } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    await crowdfunding.createProject("Small Park", "Plant trees", ethers.parseEther("5"), deadline);
    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("1") });
    await crowdfunding.connect(donorB).donate(0, { value: ethers.parseEther("1") });

    await increaseTo(deadline);
    await crowdfunding.endProject(0);

    await expect(crowdfunding.connect(donorA).claimRefund(0)).to.changeEtherBalances(
      [crowdfunding, donorA],
      [ethers.parseEther("-1"), ethers.parseEther("1")]
    );
    expect(await crowdfunding.contributions(0, donorA.address)).to.equal(0);
    await expect(crowdfunding.connect(donorA).claimRefund(0)).to.be.revertedWith("No refundable contribution");
  });

  it("grants early reward badges to the first ten unique donors", async function () {
    const { crowdfunding, donorA, donorB, donorC, donorD, donorE, donorF, donorG, donorH, donorI, donorJ, donorK } =
      await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    await crowdfunding.createProject("Reward Project", "Early donor rewards", ethers.parseEther("20"), deadline);

    const donors = [donorA, donorB, donorC, donorD, donorE, donorF, donorG, donorH, donorI, donorJ, donorK];
    for (const donor of donors) {
      await crowdfunding.connect(donor).donate(0, { value: ethers.parseEther("0.1") });
    }

    const donations = await crowdfunding.getDonations(0);
    expect(donations).to.have.lengthOf(11);
    expect(donations[0].earlyReward).to.equal(true);
    expect(donations[9].earlyReward).to.equal(true);
    expect(donations[10].earlyReward).to.equal(false);
    expect(await crowdfunding.earlyRewardEligible(0, donorA.address)).to.equal(true);
    expect(await crowdfunding.earlyRewardEligible(0, donorK.address)).to.equal(false);
  });

  it("releases milestone funds in stages and withdraws only the remaining balance", async function () {
    const { crowdfunding, creator, donorA } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    const goal = ethers.parseEther("4");
    await crowdfunding.createProject("Milestone Project", "Stage release", goal, deadline);
    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("1") });

    await expect(crowdfunding.connect(creator).releaseMilestoneFunds(0)).to.changeEtherBalances(
      [crowdfunding, creator],
      [ethers.parseEther("-1"), ethers.parseEther("1")]
    );

    let project = await crowdfunding.getProject(0);
    expect(project.milestoneReleased).to.equal(ethers.parseEther("1"));

    await expect(crowdfunding.connect(creator).releaseMilestoneFunds(0)).to.be.revertedWith(
      "No milestone funds available"
    );

    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("3") });
    await crowdfunding.connect(creator).releaseMilestoneFunds(0);
    await crowdfunding.connect(creator).releaseMilestoneFunds(0);
    project = await crowdfunding.getProject(0);
    expect(project.milestoneReleased).to.equal(ethers.parseEther("3"));

    await expect(crowdfunding.connect(creator).releaseMilestoneFunds(0)).to.be.revertedWith(
      "No milestone funds available"
    );

    await increaseTo(deadline);
    await crowdfunding.endProject(0);

    await expect(crowdfunding.connect(creator).withdrawCreatorFunds(0)).to.changeEtherBalances(
      [crowdfunding, creator],
      [ethers.parseEther("-1"), ethers.parseEther("1")]
    );
  });

  it("refunds only unreleased funds when a milestone project fails", async function () {
    const { crowdfunding, creator, donorA, donorB } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    const goal = ethers.parseEther("4");
    await crowdfunding.createProject("Partial Refund Project", "Refund unreleased balance", goal, deadline);
    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("1") });
    await crowdfunding.connect(donorB).donate(0, { value: ethers.parseEther("1") });

    await expect(crowdfunding.connect(creator).releaseMilestoneFunds(0)).to.changeEtherBalances(
      [crowdfunding, creator],
      [ethers.parseEther("-1"), ethers.parseEther("1")]
    );
    await crowdfunding.connect(creator).releaseMilestoneFunds(0);

    await increaseTo(deadline);
    await crowdfunding.endProject(0);

    await expect(crowdfunding.connect(donorA).claimRefund(0)).to.changeEtherBalances(
      [crowdfunding, donorA],
      [0, 0]
    );
    await expect(crowdfunding.connect(donorB).claimRefund(0)).to.changeEtherBalances(
      [crowdfunding, donorB],
      [0, 0]
    );
  });

  it("refunds the remaining unreleased pool proportionally when only part was released", async function () {
    const { crowdfunding, creator, donorA, donorB } = await deployFixture();
    const deadline = (await latestTimestamp()) + 3600;
    const goal = ethers.parseEther("4");
    await crowdfunding.createProject("Proportional Refund Project", "Refund by share", goal, deadline);
    await crowdfunding.connect(donorA).donate(0, { value: ethers.parseEther("1") });

    await expect(crowdfunding.connect(creator).releaseMilestoneFunds(0)).to.changeEtherBalances(
      [crowdfunding, creator],
      [ethers.parseEther("-1"), ethers.parseEther("1")]
    );

    await crowdfunding.connect(donorB).donate(0, { value: ethers.parseEther("1") });
    await increaseTo(deadline);
    await crowdfunding.endProject(0);

    await expect(crowdfunding.connect(donorA).claimRefund(0)).to.changeEtherBalances(
      [crowdfunding, donorA],
      [ethers.parseEther("-0.5"), ethers.parseEther("0.5")]
    );
    await expect(crowdfunding.connect(donorB).claimRefund(0)).to.changeEtherBalances(
      [crowdfunding, donorB],
      [ethers.parseEther("-0.5"), ethers.parseEther("0.5")]
    );
  });
});
