import fs from 'fs';
import path from 'path';
import { jest } from '@jest/globals';
import goldenSnapshot from './goldenSnapshot.js';

describe('goldenSnapshot', () => {
  const goldenFilePath = path.join('test', 'golden', 'example.json');
  const output = { human: ['Homo sapiens'] };
  const previousGolden = { human: ['Human'] };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Runs assertion with previous golden result', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);
    jest
      .spyOn(fs, 'readFileSync')
      .mockReturnValue(JSON.stringify(previousGolden));
    const assertion = jest.fn();
    goldenSnapshot(output, goldenFilePath, assertion);
    expect(assertion).toHaveBeenCalledWith(output, previousGolden);
  });

  test('Runs assertion with null when golden file does not exist', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    const assertion = jest.fn();
    goldenSnapshot(output, goldenFilePath, assertion);
    expect(assertion).toHaveBeenCalledWith(output, null);
  });

  test('Does not write golden file when assertion passes', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    const writeFileSync = jest.spyOn(fs, 'writeFileSync');
    goldenSnapshot(output, goldenFilePath, () => {});
    expect(writeFileSync).not.toHaveBeenCalled();
  });

  test('Writes golden file when assertion fails', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    const mkdirSync = jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});
    const writeFileSync = jest
      .spyOn(fs, 'writeFileSync')
      .mockImplementation(() => {});
    const error = new Error('Snapshot mismatch');
    expect(() =>
      goldenSnapshot(output, goldenFilePath, () => {
        throw error;
      })
    ).toThrow(error);
    expect(mkdirSync).toHaveBeenCalledWith(path.dirname(goldenFilePath), {
      recursive: true,
    });
    expect(writeFileSync).toHaveBeenCalledWith(
      goldenFilePath,
      JSON.stringify(output, null, 2)
    );
  });

  test('Throws when golden file contains invalid JSON', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);
    jest.spyOn(fs, 'readFileSync').mockReturnValue('invalid json');
    const assertion = jest.fn();
    expect(() => goldenSnapshot(output, goldenFilePath, assertion)).toThrow();
    expect(assertion).not.toHaveBeenCalled();
  });

  test('Generates golden file when generateGolden is true', () => {
    const mkdirSync = jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});
    const writeFileSync = jest
      .spyOn(fs, 'writeFileSync')
      .mockImplementation(() => {});
    const assertion = jest.fn();
    goldenSnapshot(output, goldenFilePath, assertion, true);
    expect(mkdirSync).toHaveBeenCalledWith(path.dirname(goldenFilePath), {
      recursive: true,
    });
    expect(writeFileSync).toHaveBeenCalledWith(
      goldenFilePath,
      JSON.stringify(output, null, 2)
    );
    expect(assertion).not.toHaveBeenCalled();
  });

  test('Does not read previous golden when generateGolden is true', () => {
    const existsSync = jest.spyOn(fs, 'existsSync');
    const readFileSync = jest.spyOn(fs, 'readFileSync');
    jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});
    jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {});
    goldenSnapshot(output, goldenFilePath, jest.fn(), true);
    expect(existsSync).not.toHaveBeenCalled();
    expect(readFileSync).not.toHaveBeenCalled();
  });

  test('Does not generate golden file when generateGolden is false', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    const writeFileSync = jest.spyOn(fs, 'writeFileSync');
    const assertion = jest.fn();
    goldenSnapshot(output, goldenFilePath, assertion, false);
    expect(assertion).toHaveBeenCalledWith(output, null);
    expect(writeFileSync).not.toHaveBeenCalled();
  });
});
