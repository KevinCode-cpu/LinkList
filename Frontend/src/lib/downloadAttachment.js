export function downloadAttachment({ headers, data }) {
  const name = headers["content-disposition"]?.match(/filename="([a-z0-9.-]+)"/i)?.[1];
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = name || "submission-attachment";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
