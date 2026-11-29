/** JSX is only valid syntax in these files; enabling it elsewhere would break `<T>value` casts in `.ts`. */
export const isJsxFile = (filePath: string): boolean => /\.[jt]sx$/i.test(filePath)
