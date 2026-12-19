import { describe, expect, it, vi } from "vitest";
import type {
  JoinApplication,
  JoinNotifier,
  JoinRequestRepository,
} from "@/domain/tryouts/join-request";
import { submitJoinApplication } from "./submit-join-application";

const application: JoinApplication = {
  path: "staff",
  staffRole: "coach",
  discord: "zen",
  birthDate: "2000-01-01",
  country: "España",
  experience: "Entreno a un equipo de 2v2 desde hace un año",
  motivation: "Quiero ayudar a que el club crezca",
};

function setup(save = vi.fn().mockResolvedValue(undefined), notify = vi.fn()) {
  const repository = { save } as unknown as JoinRequestRepository;
  const notifier: JoinNotifier = { notify };
  const onNotificationFailure = vi.fn();
  return {
    deps: { repository, notifier, onNotificationFailure },
    save,
    notify,
    onNotificationFailure,
  };
}

describe("submitJoinApplication", () => {
  it("guarda y después avisa", async () => {
    const { deps, save, notify } = setup();
    await submitJoinApplication(deps, application, "es", { utmSource: "x" });
    expect(save).toHaveBeenCalledWith(application, "es", { utmSource: "x" });
    expect(notify).toHaveBeenCalledWith(application);
  });

  it("no avisa si no se ha podido guardar", async () => {
    const { deps, notify } = setup(vi.fn().mockRejectedValue(new Error("down")));
    await expect(submitJoinApplication(deps, application, "es")).rejects.toThrow("down");
    expect(notify).not.toHaveBeenCalled();
  });

  it("deja la solicitud guardada aunque falle el aviso", async () => {
    const { deps, onNotificationFailure } = setup(
      vi.fn().mockResolvedValue(undefined),
      vi.fn().mockRejectedValue(new Error("mail")),
    );
    await submitJoinApplication(deps, application, "es");
    expect(onNotificationFailure).toHaveBeenCalled();
  });
});
