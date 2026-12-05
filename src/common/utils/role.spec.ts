import { toApiRoles } from './role.js';

describe('toApiRoles', () => {
  it('DONOR는 SPONSOR로 보인다', () => {
    expect(toApiRoles('DONOR')).toEqual(['SPONSOR']);
  });

  it('보호소는 후원자 기능도 쓰므로 SPONSOR를 함께 준다', () => {
    expect(toApiRoles('SHELTER')).toEqual(['SPONSOR', 'SHELTER']);
  });
});
