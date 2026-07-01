const form = document.querySelector("#instructionForm");
const statusEl = document.querySelector("#status");
const token = new URLSearchParams(location.search).get("token") || "";

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.dataset.error = isError ? "true" : "false";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  data.needDingTalkReply = data.needDingTalkReply === "on";
  data.source = data.bossName || "web-form";
  if (!data.instruction?.trim()) {
    setStatus("请填写指令内容。", true);
    return;
  }

  const submitButton = form.querySelector("button");
  submitButton.disabled = true;
  submitButton.textContent = "提交中...";
  try {
    const response = await fetch("/api/instructions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Relay-Token": token
      },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "提交失败");
    setStatus(`已提交，指令编号：${result.id}`);
    form.reset();
  } catch (error) {
    setStatus(`提交失败：${error.message}`, true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "提交给项目总管";
  }
});
