import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AuthModal from "./AuthModal";

vi.mock("@clerk/clerk-react", () => ({
  SignIn: () => <div>SignIn</div>,
  SignUp: () => <div>SignUp</div>,
}));

describe("AuthModal", () => {
  it("does not render when closed", () => {
    render(
      <AuthModal
        isOpen={false}
        mode="login"
        isSubmitting={false}
        error={null}
        onClose={vi.fn()}
        onModeChange={vi.fn()}
        onSubmit={vi.fn(async () => {})}
      />
    );

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("submits login payload", async () => {
    const onSubmit = vi.fn(async () => {});

    render(
      <AuthModal
        isOpen
        mode="login"
        isSubmitting={false}
        error={null}
        onClose={vi.fn()}
        onModeChange={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "chef@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password123" },
    });

    fireEvent.submit(screen.getByRole("button", { name: "Log in" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      mode: "login",
      email: "chef@example.com",
      password: "password123",
      displayName: "",
    });
  });

  it("shows register fields and mode switch callback", () => {
    const onModeChange = vi.fn();

    render(
      <AuthModal
        isOpen
        mode="register"
        isSubmitting={false}
        error={null}
        onClose={vi.fn()}
        onModeChange={onModeChange}
        onSubmit={vi.fn(async () => {})}
      />
    );

    expect(screen.getByLabelText("Display name")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(onModeChange).toHaveBeenCalledWith("login");
  });

  it("closes on escape", () => {
    const onClose = vi.fn();

    render(
      <AuthModal
        isOpen
        mode="login"
        isSubmitting={false}
        error={null}
        onClose={onClose}
        onModeChange={vi.fn()}
        onSubmit={vi.fn(async () => {})}
      />
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
