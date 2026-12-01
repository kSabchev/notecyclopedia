/**
 * Uploads Claude can turn into a draft article once their text is indexed: documents, slides, notes and MATLAB code
 * (scripts, functions and live scripts). Not spreadsheets, images, data files or mission scripts.
 */
const ARTICLE_SOURCES = /\.(pdf|docx?|odt|rtf|pptx?|odp|txt|md|m|mlx)$/i

export const canDraftArticle = (fileName: string) => ARTICLE_SOURCES.test(fileName)
