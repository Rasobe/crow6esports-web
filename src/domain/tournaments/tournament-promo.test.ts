import { describe, expect, it } from "vitest";
import { isPromotable, promoAction, promoSchedule, totalPrize } from "./tournament-promo";

const promo = {
  prizes: [75, 25],
  checkIn: { opensMinutesBefore: 60, closesMinutesBefore: 15 },
  finalsHoursAfter: 25,
};
const cup = {
  startsAt: "2027-04-17T14:00:00.000Z",
  registrationClosesAt: "2027-04-15T14:00:00.000Z",
  secondDayStartsAt: null,
};

describe("promoSchedule", () => {
  it("derives check-in and finals from the start of the tournament", () => {
    const schedule = promoSchedule(cup, promo);
    expect(schedule.registrationCloses?.toISOString()).toBe("2027-04-15T14:00:00.000Z");
    expect(schedule.checkInOpens.toISOString()).toBe("2027-04-17T13:00:00.000Z");
    expect(schedule.checkInCloses.toISOString()).toBe("2027-04-17T13:45:00.000Z");
    expect(schedule.finals.toISOString()).toBe("2027-04-18T15:00:00.000Z");
  });

  it("uses the second day of the tournament for the finals", () => {
    const secondDayStartsAt = "2027-04-18T16:30:00.000Z";
    const { finals } = promoSchedule({ ...cup, secondDayStartsAt }, promo);
    expect(finals.toISOString()).toBe(secondDayStartsAt);
  });

  it("has no registration deadline if the tournament has none", () => {
    expect(promoSchedule({ ...cup, registrationClosesAt: null }, promo).registrationCloses).toBe(
      null,
    );
  });
});

describe("promoAction", () => {
  const before = new Date("2027-03-08T10:00:00.000Z");
  const after = new Date("2027-04-15T14:00:00.000Z");

  it("invites to register only until the deadline", () => {
    expect(promoAction({ ...cup, status: "registration" }, before)).toBe("register");
    expect(promoAction({ ...cup, status: "registration" }, after)).toBe("follow");
  });

  it("follows the tournament from check-in to the podium", () => {
    expect(promoAction({ ...cup, status: "check_in" }, after)).toBe("follow");
    expect(promoAction({ ...cup, status: "live" }, after)).toBe("watch");
    expect(promoAction({ ...cup, status: "finished" }, after)).toBe("results");
  });
});

describe("isPromotable", () => {
  it("never promotes a draft or a private tournament", () => {
    expect(isPromotable({ isPrivate: false, status: "registration" })).toBe(true);
    expect(isPromotable({ isPrivate: false, status: "draft" })).toBe(false);
    expect(isPromotable({ isPrivate: true, status: "registration" })).toBe(false);
  });
});

describe("totalPrize", () => {
  it("adds up the prize of every place", () => {
    expect(totalPrize(promo)).toBe(100);
  });
});
