export interface FurnitureElement {
  id: string;
  type: string;
  width: number;
  height: number;
  depth: number;
  quantity: number;
  material: string;
}

export interface DesignJSON {
  projectName: string;
  furnitureType: string;
  layout: string;
  overallDimensions: {
    width: number;
    height: number;
    depth: number;
  };
  elements: FurnitureElement[];
  joinery: {
    screw_diameter: number;
    screw_spacing: number;
  };
}

export interface ModificationCommand {
  action: 'update' | 'add' | 'remove';
  path: string;
  value: any;
}
