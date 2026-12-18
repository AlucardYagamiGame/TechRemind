const iconButton = `
  flex size-10 flex-none cursor-pointer items-center justify-center
  rounded-full text-muted transition-colors duration-200 ease-out
  disabled:cursor-wait disabled:opacity-50
`;

export const deleteIconButtonClass = `
  ${iconButton}
  not-disabled:hover:bg-danger/10 not-disabled:hover:text-danger
`;

export const editIconButtonClass = `
  ${iconButton}
  not-disabled:hover:bg-success/10 not-disabled:hover:text-success
`;
