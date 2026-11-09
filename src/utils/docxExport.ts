import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  ImageRun,
} from 'docx';
import type { Recipe } from '../types/recipe';

/**
 * Fetch or decode an image URL / base64 string into a Uint8Array for docx embedding.
 */
async function getImageBytes(urlOrBase64: string): Promise<Uint8Array | null> {
  if (!urlOrBase64) return null;
  try {
    if (urlOrBase64.startsWith('data:image/')) {
      const parts = urlOrBase64.split(',');
      if (parts.length < 2) return null;
      const base64Data = parts[1];
      const binaryString = window.atob(base64Data);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return bytes;
    } else {
      const response = await fetch(urlOrBase64);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      return new Uint8Array(arrayBuffer);
    }
  } catch (err) {
    console.warn('Nie udało się załadować grafiki do pliku Word:', err);
    return null;
  }
}

/**
 * Generates and triggers download of a beautifully styled, magazine-grade
 * Microsoft Word (.docx) document with embedded photo thumbnail,
 * elegant typography, metadata banner, shaded ingredients table, and step-by-step instructions.
 */
export async function exportRecipeToDocx(recipe: Recipe): Promise<void> {
  const borderNone = {
    top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  };

  const subtleBorder = {
    top: { style: BorderStyle.SINGLE, size: 2, color: 'E7E5E4' },
    bottom: { style: BorderStyle.SINGLE, size: 2, color: 'E7E5E4' },
    left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  };

  // Try to load thumbnail image bytes
  const imageBytes = await getImageBytes(recipe.thumbnail);

  // 1. Header Table: Left Column (Title & Description), Right Column (Miniature Photo)
  const headerCells: TableCell[] = [
    new TableCell({
      width: { size: imageBytes ? 6200 : 9200, type: WidthType.DXA },
      borders: borderNone,
      children: [
        // Category kicker
        new Paragraph({
          spacing: { before: 0, after: 100 },
          children: [
            new TextRun({
              text: (recipe.groups.join(' · ') || 'PRZEPIS KULINARNY').toUpperCase(),
              bold: true,
              size: 19, // 9.5pt
              color: 'B45309', // Amber 700
              font: 'Segoe UI',
            }),
          ],
        }),

        // Recipe Main Title
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 0, after: 140 },
          children: [
            new TextRun({
              text: recipe.title,
              bold: true,
              size: 40, // 20pt
              color: '451A03', // Warm dark amber/chocolate
              font: 'Georgia',
            }),
          ],
        }),

        // Description
        ...(recipe.description
          ? [
              new Paragraph({
                spacing: { before: 0, after: 180 },
                children: [
                  new TextRun({
                    text: recipe.description,
                    italics: true,
                    size: 21, // 10.5pt
                    color: '57534E',
                    font: 'Segoe UI',
                  }),
                ],
              }),
            ]
          : []),
      ],
    }),
  ];

  // Right column: Photo thumbnail if available
  if (imageBytes) {
    const isPng = recipe.thumbnail && recipe.thumbnail.includes('png');
    headerCells.push(
      new TableCell({
        width: { size: 3000, type: WidthType.DXA },
        borders: borderNone,
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 0, after: 120 },
            children: [
              new ImageRun({
                type: isPng ? 'png' : 'jpg',
                data: imageBytes,
                transformation: {
                  width: 175,
                  height: 130,
                },
              }),
            ],
          }),
        ],
      })
    );
  }

  const headerTable = new Table({
    width: { size: 9200, type: WidthType.DXA },
    rows: [
      new TableRow({
        children: headerCells,
      }),
    ],
  });

  // 2. Metrics Strip Banner (Shaded in light golden amber #FEF3C7)
  const metricsTable = new Table({
    width: { size: 9200, type: WidthType.DXA },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 2300, type: WidthType.DXA },
            shading: { fill: 'FEF3C7' },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              left: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              right: { style: BorderStyle.SINGLE, size: 2, color: 'FDE68A' },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 40 },
                children: [
                  new TextRun({ text: 'Porcje: ', bold: true, size: 18, color: '78350F' }),
                  new TextRun({ text: `${recipe.servings}`, bold: true, size: 20, color: '92400E' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 2300, type: WidthType.DXA },
            shading: { fill: 'FEF3C7' },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              left: borderNone.left,
              right: { style: BorderStyle.SINGLE, size: 2, color: 'FDE68A' },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 40 },
                children: [
                  new TextRun({ text: 'Przygotowanie: ', bold: true, size: 18, color: '78350F' }),
                  new TextRun({ text: `${recipe.prepTimeMinutes} min`, bold: true, size: 20, color: '92400E' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 2300, type: WidthType.DXA },
            shading: { fill: 'FEF3C7' },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              left: borderNone.left,
              right: { style: BorderStyle.SINGLE, size: 2, color: 'FDE68A' },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 40 },
                children: [
                  new TextRun({ text: 'Gotowanie: ', bold: true, size: 18, color: '78350F' }),
                  new TextRun({ text: `${recipe.cookTimeMinutes} min`, bold: true, size: 20, color: '92400E' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 2300, type: WidthType.DXA },
            shading: { fill: 'FEF3C7' },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
              left: borderNone.left,
              right: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 40 },
                children: [
                  new TextRun({ text: 'Trudność: ', bold: true, size: 18, color: '78350F' }),
                  new TextRun({ text: `${recipe.difficulty}`, bold: true, size: 20, color: '92400E' }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 3. Ingredients Table with Shaded Rows and Checkboxes
  const ingredientTableRows: TableRow[] = [
    // Header Row
    new TableRow({
      children: [
        new TableCell({
          width: { size: 2800, type: WidthType.DXA },
          shading: { fill: 'F5F5F4' },
          borders: {
            bottom: { style: BorderStyle.SINGLE, size: 8, color: 'D97706' },
            top: borderNone.top,
            left: borderNone.left,
            right: borderNone.right,
          },
          children: [
            new Paragraph({
              spacing: { before: 60, after: 60 },
              children: [new TextRun({ text: 'Ilość i jednostka', bold: true, size: 20, color: '78350F' })],
            }),
          ],
        }),
        new TableCell({
          width: { size: 6400, type: WidthType.DXA },
          shading: { fill: 'F5F5F4' },
          borders: {
            bottom: { style: BorderStyle.SINGLE, size: 8, color: 'D97706' },
            top: borderNone.top,
            left: borderNone.left,
            right: borderNone.right,
          },
          children: [
            new Paragraph({
              spacing: { before: 60, after: 60 },
              children: [new TextRun({ text: 'Składnik', bold: true, size: 20, color: '78350F' })],
            }),
          ],
        }),
      ],
    }),
  ];

  let currentSection = '';
  recipe.ingredients.forEach((ing, i) => {
    // If section heading changed
    if (ing.section && ing.section !== currentSection) {
      currentSection = ing.section;
      ingredientTableRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 2,
              shading: { fill: 'FFFBEB' },
              borders: borderNone,
              children: [
                new Paragraph({
                  spacing: { before: 120, after: 60 },
                  children: [
                    new TextRun({
                      text: `• ${currentSection.toUpperCase()}`,
                      bold: true,
                      size: 20,
                      color: 'B45309',
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    }

    const isEven = i % 2 === 0;
    const rowShading = isEven ? 'FAFAF9' : 'FFFFFF';

    ingredientTableRows.push(
      new TableRow({
        children: [
          new TableCell({
            width: { size: 2800, type: WidthType.DXA },
            shading: { fill: rowShading },
            borders: subtleBorder,
            children: [
              new Paragraph({
                spacing: { before: 50, after: 50 },
                children: [
                  new TextRun({
                    text: `[   ]  ${ing.amount ? `${ing.amount} ` : ''}${ing.unit || ''}`.trim() || '[   ] —',
                    bold: true,
                    size: 20,
                    color: '92400E',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 6400, type: WidthType.DXA },
            shading: { fill: rowShading },
            borders: subtleBorder,
            children: [
              new Paragraph({
                spacing: { before: 50, after: 50 },
                children: [
                  new TextRun({
                    text: ing.name,
                    size: 21,
                    color: '1C1917',
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  });

  const ingredientsTable = new Table({
    width: { size: 9200, type: WidthType.DXA },
    rows: ingredientTableRows,
  });

  // 4. Steps Section
  const stepParagraphs = recipe.steps.map((step, idx) => {
    return [
      // Step Title Banner
      new Paragraph({
        heading: HeadingLevel.HEADING_3,
        spacing: { before: 200, after: 60 },
        children: [
          new TextRun({
            text: `Krok ${idx + 1}.`,
            bold: true,
            size: 24, // 12pt
            color: '92400E',
            font: 'Georgia',
          }),
          ...(step.timerMinutes
            ? [
                new TextRun({
                  text: `   (⏱ Minutnik: ${step.timerMinutes} min)`,
                  italics: true,
                  size: 20,
                  color: '78716C',
                  font: 'Segoe UI',
                }),
              ]
            : []),
        ],
      }),

      // Step Instruction
      new Paragraph({
        spacing: { before: 0, after: step.tip ? 60 : 140 },
        children: [
          new TextRun({
            text: step.instruction,
            size: 22, // 11pt
            color: '1C1917',
            font: 'Segoe UI',
          }),
        ],
      }),

      // Chef tip if present
      ...(step.tip
        ? [
            new Table({
              width: { size: 9200, type: WidthType.DXA },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 9200, type: WidthType.DXA },
                      shading: { fill: 'FEFCE8' }, // Light yellow callout
                      borders: {
                        left: { style: BorderStyle.SINGLE, size: 16, color: 'F59E0B' },
                        top: borderNone.top,
                        right: borderNone.right,
                        bottom: borderNone.bottom,
                      },
                      children: [
                        new Paragraph({
                          spacing: { before: 60, after: 60 },
                          children: [
                            new TextRun({
                              text: `💡 Wskazówka szefa kuchni: ${step.tip}`,
                              italics: true,
                              size: 20,
                              color: '78350F',
                              font: 'Segoe UI',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new Paragraph({ spacing: { before: 0, after: 120 } }),
          ]
        : []),
    ];
  }).flat();

  // Create Document
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1080, // 0.75 inch margins for elegant cookbook look
              bottom: 1080,
              left: 1080,
              right: 1080,
            },
          },
        },
        children: [
          // Header with Photo & Title
          headerTable,

          // Space before metrics
          new Paragraph({ spacing: { before: 140, after: 0 } }),

          // Metrics Banner
          metricsTable,

          // Space before ingredients
          new Paragraph({ spacing: { before: 240, after: 0 } }),

          // Section Title: Składniki
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 100, after: 120 },
            children: [
              new TextRun({
                text: 'SKŁADNIKI',
                bold: true,
                size: 26, // 13pt
                color: '78350F',
                font: 'Georgia',
              }),
            ],
          }),

          // Ingredients Table
          ingredientsTable,

          // Space before steps
          new Paragraph({ spacing: { before: 240, after: 0 } }),

          // Section Title: Sposób przygotowania
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 100, after: 120 },
            children: [
              new TextRun({
                text: 'SPOSÓB PRZYGOTOWANIA',
                bold: true,
                size: 26, // 13pt
                color: '78350F',
                font: 'Georgia',
              }),
            ],
          }),

          // Preparation Steps
          ...stepParagraphs,

          // Chef notes box if present
          ...(recipe.notes
            ? [
                new Paragraph({ spacing: { before: 200, after: 0 } }),
                new Table({
                  width: { size: 9200, type: WidthType.DXA },
                  rows: [
                    new TableRow({
                      children: [
                        new TableCell({
                          width: { size: 9200, type: WidthType.DXA },
                          shading: { fill: 'F5F5F4' },
                          borders: {
                            left: { style: BorderStyle.SINGLE, size: 16, color: 'D97706' },
                            top: borderNone.top,
                            right: borderNone.right,
                            bottom: borderNone.bottom,
                          },
                          children: [
                            new Paragraph({
                              spacing: { before: 80, after: 40 },
                              children: [
                                new TextRun({
                                  text: 'Notatki kucharza & podawanie:',
                                  bold: true,
                                  size: 21,
                                  color: '44403C',
                                  font: 'Segoe UI',
                                }),
                              ],
                            }),
                            new Paragraph({
                              spacing: { before: 0, after: 80 },
                              children: [
                                new TextRun({
                                  text: recipe.notes,
                                  italics: true,
                                  size: 21,
                                  color: '57534E',
                                  font: 'Segoe UI',
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ]
            : []),

          // Elegant Document Footer
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 400, after: 100 },
            children: [
              new TextRun({
                text: 'Wygenerowano z aplikacji Książka Przepisów Cookmate PL  ·  Smacznego!',
                italics: true,
                size: 16, // 8pt
                color: 'A8A29E',
                font: 'Segoe UI',
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const sanitizedTitle = recipe.title.replace(/[/\\?%*:|"<>]/g, '-').trim() || 'przepis';
  downloadBlob(blob, `${sanitizedTitle}.docx`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
